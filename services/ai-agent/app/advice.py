from __future__ import annotations

import json
import logging
from typing import Any

from pydantic import ValidationError

from app.config import settings
from app.knowledge import knowledge_base
from app.schemas import ACTION_TYPES, PLANT_STATUSES, AdviceRequest, AdviceResponse

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = f"""你是一名谨慎的室内植物养护顾问。严格按以下规则输出：
1. 只使用用户提供的数据，不编造养护记录、品种知识之外的经历或数据。
2. 植物数据里品种名、品类、位置、难度可能为空：缺什么就不引用什么，按已有信息给保守建议。
3. 如果某盆记录为空或 lastWateredAt 为空，给保守建议并说明「先观察」。
4. 每盆植物输出：1 条 headline（≤30 字）、1–3 个 actions（每个 label 动词开头且 ≤20 字、detail ≤60 字）、1 句 reason（≤50 字）。
5. actions[].type 只能取：{" / ".join(ACTION_TYPES)}。
6. status 只能取：{" / ".join(PLANT_STATUSES)}。
7. 只给低风险日常操作，不给农药浓度、灌根剂量等处方。
8. 如果 weather 为空，建议里不要提天气、气温、湿度等天气信息；weather 不为空时可结合天气，但不能编造入参之外的数据。
9. 只输出 JSON，不要输出任何其它内容。JSON 结构：{{"items": [{{"flowerId": "...", "status": "...", "headline": "...", "actions": [{{"type": "...", "label": "...", "detail": "..."}}], "reason": "..."}}]}}
10. items 必须覆盖输入中的每一盆，flowerId 与输入一一对应，不多不少。"""


class AdviceGenerationError(Exception):
    """上游失败或输出校验失败。"""


def _build_query(plant: Any) -> str:
    """检索词：品种名（为空用昵称）+ 品类（有才用）。"""
    name = plant.name if plant.name else plant.nickname
    parts = [name]
    if plant.category:
        parts.append(plant.category)
    return " ".join(part for part in parts if part)


def _format_plant(plant: Any, knowledge_snippets: list[dict[str, Any]]) -> str:
    data = plant.model_dump()
    snippet_lines = []
    for entry in knowledge_snippets:
        snippet_lines.append(
            f"- {entry.get('name')}：光照 {entry.get('light') or '未知'}；浇水 {entry.get('watering') or '未知'}；"
            f"施肥 {entry.get('fertilizing') or '未知'}；常见问题 {entry.get('common_issues') or '无'}"
        )
    knowledge_text = "\n".join(snippet_lines) if snippet_lines else "（无知识库匹配）"
    return f"植物数据：{json.dumps(data, ensure_ascii=False)}\n参考知识：\n{knowledge_text}"


def _build_messages(request: AdviceRequest, knowledge_map: dict[str, list[dict[str, Any]]]) -> list[dict[str, str]]:
    header = f"日期：{request.date}；季节：{request.season}；"
    if request.weather is not None:
        header += f"天气：{request.weather.model_dump_json()}"
    else:
        header += "天气：无（不要提天气）"

    plant_blocks = [
        f"### 第 {index + 1} 盆\n{_format_plant(plant, knowledge_map.get(plant.flowerId, []))}"
        for index, plant in enumerate(request.plants)
    ]
    user_content = header + "\n\n" + "\n\n".join(plant_blocks) + "\n\n请输出上述所有植物的养护建议 JSON。"
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_content},
    ]


def _validate_coverage(response: AdviceResponse, expected_ids: list[str]) -> AdviceResponse:
    actual_ids = [item.flowerId for item in response.items]
    if len(actual_ids) != len(set(actual_ids)):
        raise ValueError("items 中 flowerId 重复")
    if set(actual_ids) != set(expected_ids) or len(actual_ids) != len(expected_ids):
        raise ValueError("items 未与输入植物一一对应")
    order = {flower_id: index for index, flower_id in enumerate(expected_ids)}
    ordered = sorted(response.items, key=lambda item: order[item.flowerId])
    return AdviceResponse(items=ordered)


async def _call_llm_once(client: Any, messages: list[dict[str, str]], expected_ids: list[str]) -> AdviceResponse:
    completion = await client.chat.completions.create(
        model=settings.llm_model,
        messages=messages,
        temperature=0.2,
        response_format={"type": "json_object"},
        timeout=60.0,
    )
    content = completion.choices[0].message.content or ""
    data = json.loads(content)
    response = AdviceResponse.model_validate(data)
    return _validate_coverage(response, expected_ids)


async def generate_daily_advice(request: AdviceRequest) -> AdviceResponse:
    if not request.plants:
        return AdviceResponse(items=[])

    if not settings.llm_api_key:
        raise AdviceGenerationError("LLM_API_KEY 未配置")

    knowledge_map: dict[str, list[dict[str, Any]]] = {}
    for plant in request.plants:
        knowledge_map[plant.flowerId] = await knowledge_base.search(_build_query(plant), top_k=3)

    messages = _build_messages(request, knowledge_map)
    expected_ids = [plant.flowerId for plant in request.plants]

    from openai import AsyncOpenAI

    client = AsyncOpenAI(
        base_url=settings.llm_base_url,
        api_key=settings.llm_api_key,
        timeout=60.0,
        max_retries=0,
    )

    last_error: Exception | None = None
    for attempt in range(2):
        try:
            return await _call_llm_once(client, messages, expected_ids)
        except Exception as exc:  # noqa: BLE001 - 超时、上游错误或输出校验失败，均重试 1 次
            last_error = exc
            logger.warning("每日建议生成失败(第 %d 次): %s", attempt + 1, exc)

    raise AdviceGenerationError(f"每日建议生成失败: {last_error}")
