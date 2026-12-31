from __future__ import annotations

import base64
import logging

import httpx

from app.config import settings
from app.vision.types import ChannelCandidate, ChannelResult

logger = logging.getLogger(__name__)

PLANT_ID_URL = "https://api.plant.id/v3/identification"


async def identify(image_bytes: bytes) -> ChannelResult | None:
    if not settings.plant_id_api_key:
        return None

    async with httpx.AsyncClient(timeout=httpx.Timeout(60.0)) as client:
        response = await client.post(
            PLANT_ID_URL,
            headers={"Api-Key": settings.plant_id_api_key},
            json={
                "images": [base64.b64encode(image_bytes).decode("ascii")],
                "similar_images": False,
            },
        )
    if response.status_code >= 400:
        raise RuntimeError(f"Plant.id HTTP {response.status_code}")

    data = response.json()
    result = data.get("result") or {}
    is_plant = (result.get("is_plant") or {}).get("binary")
    if is_plant is False:
        return None

    suggestions = ((result.get("classification") or {}).get("suggestions")) or []
    candidates: list[ChannelCandidate] = []
    for item in suggestions:
        if not isinstance(item, dict):
            continue
        name = item.get("name")
        probability = item.get("probability")
        if isinstance(name, str) and name.strip() and isinstance(probability, (int, float)) and not isinstance(probability, bool):
            candidates.append(ChannelCandidate(name=name.strip(), score=float(probability)))

    if not candidates:
        return None
    return ChannelResult(candidates=candidates)
