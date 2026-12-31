from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class ChannelCandidate:
    name: str
    score: float


@dataclass
class ChannelResult:
    candidates: list[ChannelCandidate] = field(default_factory=list)
