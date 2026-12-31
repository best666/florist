"""知识库向量入库脚本：python scripts/ingest_knowledge.py --rebuild"""

from __future__ import annotations

import argparse
import asyncio
import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import settings  # noqa: E402
from app.knowledge import COLLECTION_NAME, build_document, load_entries  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("ingest_knowledge")

BATCH_SIZE = 10


async def _embed(texts: list[str]) -> list[list[float]]:
    from openai import AsyncOpenAI

    client = AsyncOpenAI(
        base_url=settings.embedding_base_url,
        api_key=settings.embedding_api_key,
        timeout=60.0,
        max_retries=1,
    )
    response = await client.embeddings.create(model=settings.embedding_model, input=texts)
    return [item.embedding for item in response.data]


async def ingest(rebuild: bool) -> int:
    entries = load_entries()
    if not settings.embedding_api_key:
        logger.warning("EMBEDDING_API_KEY 未配置，无法建立向量索引；运行时检索将降级为关键词匹配")
        return 0

    import chromadb

    client = chromadb.PersistentClient(path=settings.chroma_persist_dir)
    if rebuild:
        try:
            client.delete_collection(COLLECTION_NAME)
        except Exception:  # noqa: BLE001 - collection 不存在时忽略
            pass
    collection = client.get_or_create_collection(COLLECTION_NAME)

    indexed = 0
    for start in range(0, len(entries), BATCH_SIZE):
        batch = entries[start:start + BATCH_SIZE]
        documents = [build_document(entry) for entry in batch]
        embeddings = await _embed(documents)
        collection.upsert(
            ids=[str(entry["id"]) for entry in batch],
            documents=documents,
            embeddings=embeddings,
            metadatas=[
                {"name": str(entry.get("name") or ""), "category": str(entry.get("category") or "")}
                for entry in batch
            ],
        )
        indexed += len(batch)

    return indexed


def main() -> None:
    parser = argparse.ArgumentParser(description="知识库入库")
    parser.add_argument("--rebuild", action="store_true", help="清空 collection 后重建")
    args = parser.parse_args()
    indexed = asyncio.run(ingest(args.rebuild))
    print(f"indexed={indexed}")


if __name__ == "__main__":
    main()
