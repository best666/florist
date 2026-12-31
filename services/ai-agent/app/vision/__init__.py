from __future__ import annotations

import base64
import json
import logging
from io import BytesIO
from typing import Any, Awaitable, Callable

from PIL import Image

from app.config import settings
from app.knowledge import knowledge_base
from app.schemas import CareSummary, IdentifyCandidate, IdentifyResult
from app.vision import baidu, plant_id, qwen_vl
from app.vision.types import ChannelResult

logger = logging.getLogger(__name__)

CHANNELS: dict[str, Callable[[bytes], Awaitable[ChannelResult | None]]] = {
    "baidu": baidu.identify,
    "qwen-vl": qwen_vl.identify,
    "plant-id": plant_id.identify,
}
DEFAULT_FALLBACK_ORDER = ["baidu", "qwen-vl"]
MAX_CANDIDATES = 3


def get_fallback_order() -> list[str]:
    order = [
        item.strip().lower()
        for item in settings.vision_fallback_order.split(",")
        if item.strip().lower() in CHANNELS
    ]
    return order or DEFAULT_FALLBACK_ORDER


def _normalize_image(image_base64: str) -> bytes | None:
    """校验并统一转成 JPEG，便于各通道复用。"""
    try:
        raw = base64.b64decode(image_base64, validate=False)
        with Image.open(BytesIO(raw)) as image:
            image.verify()
        with Image.open(BytesIO(raw)) as image:
            converted = image.convert("RGB")
            buffer = BytesIO()
            converted.save(buffer, format="JPEG", quality=85)
            return buffer.getvalue()
    except Exception as exc:  # noqa: BLE001 - 图片非法时按识别不到处理
        logger.warning("图片解码失败: %s", exc)
        return None


def _not_identified() -> IdentifyResult:
    return IdentifyResult(
        identified=False,
        speciesName="",
        commonNames=[],
        confidence="low",
        candidates=[],
        careSummary=None,
        source="none",
    )


def _normalize_species(name: str) -> tuple[str, list[str], dict[str, Any] | None]:
    entry = knowledge_base.find_species(name)
    if entry is None:
        return name, [name], None

    standard = str(entry.get("name") or name)
    aliases = [str(alias) for alias in entry.get("aliases") or [] if str(alias) and str(alias) != standard]
    return standard, [standard, *aliases], entry


def _care_summary_from_entry(entry: dict[str, Any]) -> CareSummary:
    note_parts = [
        f"{label}：{entry[key]}"
        for key, label in (("temperature", "温度"), ("humidity", "湿度"), ("soil", "土壤"))
        if entry.get(key)
    ]
    return CareSummary(
        light=str(entry.get("light") or ""),
        watering=str(entry.get("watering") or ""),
        fertilizing=str(entry.get("fertilizing") or ""),
        notes="；".join(note_parts) or "通用建议",
    )


async def _generate_care_summary(species_name: str) -> CareSummary | None:
    """知识库未命中时由 LLM 生成，notes 末尾加「通用建议」。"""
    if not settings.llm_api_key:
        return None

    from openai import AsyncOpenAI

    client = AsyncOpenAI(
        base_url=settings.llm_base_url,
        api_key=settings.llm_api_key,
        timeout=60.0,
        max_retries=0,
    )
    prompt = (
        f"请给出「{species_name}」的简明养护要点，只输出 JSON，不要输出其它内容："
        '{"light":"光照","watering":"浇水","fertilizing":"施肥","notes":"补充说明"}，每个字段 30 字以内。'
    )
    for attempt in range(2):
        try:
            response = await client.chat.completions.create(
                model=settings.llm_model,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.2,
                response_format={"type": "json_object"},
            )
            data = json.loads(response.choices[0].message.content or "")
            summary = CareSummary(
                light=str(data.get("light") or ""),
                watering=str(data.get("watering") or ""),
                fertilizing=str(data.get("fertilizing") or ""),
                notes=str(data.get("notes") or ""),
            )
            if "通用建议" not in summary.notes:
                summary.notes = f"{summary.notes}（通用建议）" if summary.notes else "（通用建议）"
            return summary
        except Exception as exc:  # noqa: BLE001 - 重试 1 次后返回 None
            logger.warning("LLM 生成养护要点失败(第 %d 次): %s", attempt + 1, exc)
    return None


async def identify_plant(image_base64: str, _mime_type: str) -> IdentifyResult:
    image_bytes = _normalize_image(image_base64)
    if image_bytes is None:
        return _not_identified()

    channel_result: ChannelResult | None = None
    source = "none"
    for channel in get_fallback_order():
        try:
            result = await CHANNELS[channel](image_bytes)
        except Exception as exc:  # noqa: BLE001 - 失败走下一通道
            logger.warning("识别通道 %s 失败: %s", channel, exc)
            result = None
        if result is not None and result.candidates:
            channel_result = result
            source = channel
            break

    if channel_result is None:
        return _not_identified()

    # 归一（命中知识库别名换成标准名）、去重、降序、取前 3
    best_by_name: dict[str, float] = {}
    for candidate in channel_result.candidates:
        standard_name, _, _ = _normalize_species(candidate.name)
        score = max(0.0, min(candidate.score, 1.0))
        if score > best_by_name.get(standard_name, -1.0):
            best_by_name[standard_name] = score

    ranked = sorted(best_by_name.items(), key=lambda item: item[1], reverse=True)[:MAX_CANDIDATES]
    candidates = [IdentifyCandidate(name=name, score=round(score, 4)) for name, score in ranked]
    if not candidates:
        return _not_identified()

    top_name = candidates[0].name
    top_score = candidates[0].score
    species_name, common_names, entry = _normalize_species(top_name)
    if top_score >= 0.8:
        confidence = "high"
    elif top_score >= 0.5:
        confidence = "medium"
    else:
        confidence = "low"

    care_summary = _care_summary_from_entry(entry) if entry is not None else await _generate_care_summary(species_name)

    return IdentifyResult(
        identified=True,
        speciesName=species_name,
        commonNames=common_names,
        confidence=confidence,
        candidates=candidates,
        careSummary=care_summary,
        source=source,  # type: ignore[arg-type]
    )
