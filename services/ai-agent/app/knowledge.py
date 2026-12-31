from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from app.config import settings

logger = logging.getLogger(__name__)

KNOWLEDGE_PATH = Path(__file__).resolve().parent.parent / "data" / "knowledge" / "plants.jsonl"
COLLECTION_NAME = "plant_knowledge"


def load_entries(path: Path = KNOWLEDGE_PATH) -> list[dict[str, Any]]:
    """读取 jsonl 知识库（UTF-8 无 BOM，一行一条，跳过空行）。"""
    if not path.exists():
        return []

    entries: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8") as handle:
        for line in handle:
            stripped = line.strip()
            if not stripped:
                continue
            entries.append(json.loads(stripped))
    return entries


def build_document(entry: dict[str, Any]) -> str:
    """拼接条目全文用于向量化与关键词匹配。"""
    aliases = " ".join(entry.get("aliases") or [])
    parts = [
        str(entry.get("name") or ""),
        aliases,
        str(entry.get("category") or ""),
        f"光照:{entry.get('light') or ''}",
        f"浇水:{entry.get('watering') or ''}",
        f"施肥:{entry.get('fertilizing') or ''}",
        f"土壤:{entry.get('soil') or ''}",
        f"温度:{entry.get('temperature') or ''}",
        f"湿度:{entry.get('humidity') or ''}",
        f"常见问题:{entry.get('common_issues') or ''}",
        f"病虫害:{entry.get('pests') or ''}",
    ]
    return " ".join(part for part in parts if part)


class KnowledgeBase:
    def __init__(self) -> None:
        self._entries = load_entries()
        self._by_id = {str(entry.get("id")): entry for entry in self._entries}
        self._collection: Any = None

    @property
    def entries(self) -> list[dict[str, Any]]:
        return self._entries

    def count(self) -> int:
        return len(self._entries)

    def find_species(self, name: str) -> dict[str, Any] | None:
        """按标准名 / 别名精确匹配，再按包含关系兜底。"""
        key = name.strip().lower()
        if not key:
            return None

        for entry in self._entries:
            candidates = [str(entry.get("name") or ""), *[str(alias) for alias in entry.get("aliases") or []]]
            if any(candidate.strip().lower() == key for candidate in candidates if candidate):
                return entry

        for entry in self._entries:
            standard = str(entry.get("name") or "")
            if standard and (standard in name or name in standard):
                return entry
        return None

    async def search(self, query: str, top_k: int = 3) -> list[dict[str, Any]]:
        """优先向量检索；embedding 未配置或失败时降级为关键词匹配。"""
        if settings.embedding_api_key:
            try:
                results = await self._vector_search(query, top_k)
                if results:
                    return results
            except Exception as exc:  # noqa: BLE001 - 降级兜底
                logger.warning("向量检索失败，降级为关键词匹配: %s", exc)
        return self._keyword_search(query, top_k)

    def _keyword_search(self, query: str, top_k: int) -> list[dict[str, Any]]:
        lowered = query.lower()
        scored: list[tuple[int, dict[str, Any]]] = []
        for entry in self._entries:
            score = 0
            names = [str(entry.get("name") or ""), *[str(alias) for alias in entry.get("aliases") or []]]
            for name in names:
                if name and name.lower() in lowered:
                    score += 2
            category = str(entry.get("category") or "")
            if category and category.lower() in lowered:
                score += 1
            if score > 0:
                scored.append((score, entry))
        scored.sort(key=lambda item: item[0], reverse=True)
        return [entry for _, entry in scored[:top_k]]

    async def _vector_search(self, query: str, top_k: int) -> list[dict[str, Any]]:
        collection = self._get_collection()
        if collection.count() == 0:
            return []

        embeddings = await self._embed([query])
        result = collection.query(query_embeddings=embeddings, n_results=min(top_k, max(collection.count(), 1)))
        ids = (result.get("ids") or [[]])[0]
        return [self._by_id[item_id] for item_id in ids if item_id in self._by_id]

    async def _embed(self, texts: list[str]) -> list[list[float]]:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(
            base_url=settings.embedding_base_url,
            api_key=settings.embedding_api_key,
            timeout=30.0,
            max_retries=0,
        )
        response = await client.embeddings.create(model=settings.embedding_model, input=texts)
        return [item.embedding for item in response.data]

    def _get_collection(self) -> Any:
        if self._collection is None:
            import chromadb

            client = chromadb.PersistentClient(path=settings.chroma_persist_dir)
            self._collection = client.get_or_create_collection(COLLECTION_NAME)
        return self._collection


knowledge_base = KnowledgeBase()
