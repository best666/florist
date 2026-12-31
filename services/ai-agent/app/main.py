from __future__ import annotations

import logging

from fastapi import Depends, FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.advice import AdviceGenerationError, generate_daily_advice
from app.config import settings
from app.knowledge import knowledge_base
from app.schemas import AdviceRequest, HealthResponse, IdentifyRequest, IdentifyResult
from app.vision import identify_plant

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


class ApiError(Exception):
    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


def _error_response(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"error": {"code": code, "message": message}})


app = FastAPI(title="Florist AI Agent", version="0.2.0")


@app.exception_handler(ApiError)
async def api_error_handler(_: Request, exc: ApiError) -> JSONResponse:
    return _error_response(exc.status_code, exc.code, exc.message)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    messages = "; ".join(
        f"{'.'.join(str(part) for part in error.get('loc', []))}: {error.get('msg', '')}"
        for error in exc.errors()
    )
    return _error_response(400, "BAD_REQUEST", messages or "请求参数不合法")


def require_api_key(x_api_key: str | None = Header(default=None, alias="x-api-key")) -> None:
    if x_api_key != settings.api_key:
        raise ApiError(401, "UNAUTHORIZED", "x-api-key 不正确")


@app.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(
        llmConfigured=bool(settings.llm_api_key),
        visionProvider=settings.vision_provider,
        knowledgeCount=knowledge_base.count(),
    )


@app.post("/identify", response_model=IdentifyResult)
async def identify(payload: IdentifyRequest, _: None = Depends(require_api_key)) -> IdentifyResult:
    return await identify_plant(payload.imageBase64, payload.mimeType)


@app.post("/advice/daily")
async def advice_daily(payload: AdviceRequest, _: None = Depends(require_api_key)) -> dict:
    try:
        response = await generate_daily_advice(payload)
    except AdviceGenerationError as exc:
        logger.warning("每日建议失败: %s", exc)
        raise ApiError(502, "AI_ADVICE_FAILED", "今日建议未生成，稍后再试") from exc
    return response.model_dump()
