from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator


# ---------------------------------------------------------------- 识别


class IdentifyRequest(BaseModel):
    imageBase64: str = Field(min_length=1)
    mimeType: str = Field(min_length=1)


class IdentifyCandidate(BaseModel):
    name: str
    score: float


class CareSummary(BaseModel):
    light: str
    watering: str
    fertilizing: str
    notes: str


class IdentifyResult(BaseModel):
    identified: bool
    speciesName: str
    commonNames: list[str]
    confidence: Literal["high", "medium", "low"]
    candidates: list[IdentifyCandidate]
    careSummary: CareSummary | None
    source: Literal["baidu", "qwen-vl", "plant-id", "none"]


# ---------------------------------------------------------------- 每日建议

PLANT_STATUSES = ("normal", "needs_water", "needs_fertilizer", "dormant", "abnormal")
ACTION_TYPES = (
    "watering",
    "fertilizing",
    "pruning",
    "repotting",
    "pest_control",
    "leaf_cleaning",
    "light_adjustment",
    "other",
)

PlantStatus = Literal["normal", "needs_water", "needs_fertilizer", "dormant", "abnormal"]
ActionType = Literal[
    "watering",
    "fertilizing",
    "pruning",
    "repotting",
    "pest_control",
    "leaf_cleaning",
    "light_adjustment",
    "other",
]


class WeatherSnapshot(BaseModel):
    cityName: str
    weatherText: str
    temperature: float
    tempMin: float
    tempMax: float
    humidity: float
    reportTime: str


class AdvicePlantRecord(BaseModel):
    actionType: str
    note: str | None = None
    createdAt: str


class AdvicePlant(BaseModel):
    flowerId: str
    name: str | None = None
    nickname: str
    category: str | None = None
    placement: str | None = None
    careDifficulty: str | None = None
    careStatus: str
    note: str | None = None
    purchasedAt: str | None = None
    lastWateredAt: str | None = None
    lastFertilizedAt: str | None = None
    records: list[AdvicePlantRecord] = Field(default_factory=list)


class AdviceRequest(BaseModel):
    date: str
    season: str
    weather: WeatherSnapshot | None = None
    plants: list[AdvicePlant]

    @field_validator("plants")
    @classmethod
    def _max_plants(cls, value: list[AdvicePlant]) -> list[AdvicePlant]:
        if len(value) > 10:
            raise ValueError("单次 plants 不能超过 10 盆")
        return value


class AdviceAction(BaseModel):
    type: ActionType
    label: str = Field(min_length=1)
    detail: str = Field(min_length=1)


class AdviceItem(BaseModel):
    flowerId: str
    status: PlantStatus
    headline: str = Field(min_length=1)
    actions: list[AdviceAction] = Field(min_length=1, max_length=3)
    reason: str = Field(min_length=1)


class AdviceResponse(BaseModel):
    items: list[AdviceItem]


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    llmConfigured: bool
    visionProvider: str
    knowledgeCount: int
