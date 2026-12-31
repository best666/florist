from __future__ import annotations

import base64
import logging
import time

import httpx

from app.config import settings
from app.vision.types import ChannelCandidate, ChannelResult

logger = logging.getLogger(__name__)

TOKEN_URL = "https://aip.baidubce.com/oauth/2.0/token"
PLANT_URL = "https://aip.baidubce.com/rest/2.0/image-classify/v1/plant"
TOKEN_SAFETY_SECONDS = 300

_token_cache: dict[str, float | str | None] = {"token": None, "expires_at": 0.0}


def _clear_token_cache() -> None:
    _token_cache["token"] = None
    _token_cache["expires_at"] = 0.0


async def _get_access_token(client: httpx.AsyncClient) -> str:
    now = time.time()
    cached_token = _token_cache.get("token")
    cached_expires_at = float(_token_cache.get("expires_at") or 0.0)
    if isinstance(cached_token, str) and cached_expires_at > now:
        return cached_token

    response = await client.post(
        TOKEN_URL,
        params={
            "grant_type": "client_credentials",
            "client_id": settings.baidu_plant_api_key,
            "client_secret": settings.baidu_plant_secret_key,
        },
    )
    data = response.json()
    token = data.get("access_token")
    expires_in = float(data.get("expires_in") or 0)
    if not isinstance(token, str) or not token:
        raise RuntimeError(f"百度 token 获取失败: {data.get('error_description') or data}")

    _token_cache["token"] = token
    _token_cache["expires_at"] = now + max(expires_in - TOKEN_SAFETY_SECONDS, 60.0)
    return token


async def identify(image_bytes: bytes) -> ChannelResult | None:
    if not settings.baidu_plant_api_key or not settings.baidu_plant_secret_key:
        return None

    data: dict = {}
    async with httpx.AsyncClient(timeout=httpx.Timeout(60.0)) as client:
        for attempt in range(2):
            token = await _get_access_token(client)
            response = await client.post(
                PLANT_URL,
                params={"access_token": token},
                data={"image": base64.b64encode(image_bytes).decode("ascii")},
            )
            data = response.json()
            if data.get("error_code") in (110, 111) and attempt == 0:
                _clear_token_cache()
                continue
            break

    results = data.get("result") or []
    candidates: list[ChannelCandidate] = []
    for item in results:
        if not isinstance(item, dict):
            continue
        name = item.get("name")
        score = item.get("score")
        if isinstance(name, str) and name.strip() and isinstance(score, (int, float)) and not isinstance(score, bool):
            candidates.append(ChannelCandidate(name=name.strip(), score=float(score)))

    if not candidates:
        return None
    return ChannelResult(candidates=candidates)
