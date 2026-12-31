from __future__ import annotations

import base64
import json
import logging

from openai import AsyncOpenAI

from app.config import settings
from app.vision.types import ChannelCandidate, ChannelResult

logger = logging.getLogger(__name__)

DASHSCOPE_BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1"
# qwen-vl 无 score 时按置信描述映射
CONFIDENCE_SCORE_MAP = {"确定": 0.9, "可能": 0.6, "不确定": 0.3}
DEFAULT_SCORE = 0.3

PROMPT = """识别这张图片中的植物品种，只输出 JSON，不要输出其它内容。
JSON 结构：
{
  "identified": true 或 false（图中是否是能识别的植物）,
  "confidence": "确定" | "可能" | "不确定",
  "speciesName": "最可能的品种中文名",
  "commonNames": ["常用中文名", "别名"],
  "candidates": [{"name": "候选中文名", "score": 0.0 到 1.0 的数字}]
}
candidates 给 1-3 个，按可能性从高到低；如果图中不是植物或无法判断，identified 为 false。"""


async def identify(image_bytes: bytes) -> ChannelResult | None:
    if not settings.dashscope_api_key:
        return None

    client = AsyncOpenAI(
        base_url=DASHSCOPE_BASE_URL,
        api_key=settings.dashscope_api_key,
        timeout=60.0,
        max_retries=0,
    )
    data_url = f"data:image/jpeg;base64,{base64.b64encode(image_bytes).decode('ascii')}"
    messages = [
        {"role": "system", "content": "你是植物识别助手，只输出严格 JSON。"},
        {
            "role": "user",
            "content": [
                {"type": "image_url", "image_url": {"url": data_url}},
                {"type": "text", "text": PROMPT},
            ],
        },
    ]

    payload = None
    for attempt in range(2):
        try:
            response = await client.chat.completions.create(
                model=settings.qwen_vl_model,
                messages=messages,
                temperature=0,
                response_format={"type": "json_object"},
            )
            content = response.choices[0].message.content or ""
            parsed = json.loads(content)
            if isinstance(parsed, dict):
                payload = parsed
                break
        except Exception as exc:  # noqa: BLE001 - 重试 1 次后放弃
            logger.warning("qwen-vl 调用或解析失败(第 %d 次): %s", attempt + 1, exc)

    if not isinstance(payload, dict) or not payload.get("identified"):
        return None

    confidence_text = str(payload.get("confidence") or "").strip()
    mapped_score = CONFIDENCE_SCORE_MAP.get(confidence_text, DEFAULT_SCORE)

    raw_candidates = payload.get("candidates")
    if not isinstance(raw_candidates, list) or not raw_candidates:
        species_name = payload.get("speciesName")
        raw_candidates = [{"name": species_name}] if isinstance(species_name, str) and species_name.strip() else []

    candidates: list[ChannelCandidate] = []
    for item in raw_candidates:
        if not isinstance(item, dict):
            continue
        name = item.get("name")
        if not isinstance(name, str) or not name.strip():
            continue
        raw_score = item.get("score")
        if isinstance(raw_score, (int, float)) and not isinstance(raw_score, bool):
            score = max(0.0, min(float(raw_score), 1.0))
        else:
            score = mapped_score
        candidates.append(ChannelCandidate(name=name.strip(), score=score))

    if not candidates:
        return None
    return ChannelResult(candidates=candidates)
