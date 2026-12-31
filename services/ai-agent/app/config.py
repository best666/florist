from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # LLM（OpenAI 兼容，默认 DeepSeek）
    llm_base_url: str = "https://api.deepseek.com/v1"
    llm_api_key: str = ""
    llm_model: str = "deepseek-chat"

    # 植物识别通道
    vision_provider: str = "baidu"
    vision_fallback_order: str = "baidu,qwen-vl"

    baidu_plant_api_key: str = ""
    baidu_plant_secret_key: str = ""

    dashscope_api_key: str = ""
    qwen_vl_model: str = "qwen3-vl-plus"

    plant_id_api_key: str = ""

    # 向量检索（embedding）
    embedding_base_url: str = "https://dashscope.aliyuncs.com/compatible-mode/v1"
    embedding_api_key: str = ""
    embedding_model: str = "text-embedding-v3"

    # 服务
    api_key: str = "florist-agent-api-key-change-me"
    chroma_persist_dir: str = "./data/chroma"


settings = Settings()
