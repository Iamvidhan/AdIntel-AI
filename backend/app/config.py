from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "AdIntel AI"
    app_version: str = "1.0.0"
    api_prefix: str = "/api/v1"

    # Server-side Meta & Scrapingdog credentials (never exposed to frontend)
    meta_access_token: str = ""
    meta_graph_api_version: str = "v21.0"
    scrapingdog_api_key: str = "SCRAPINGDOG_API_KEY"

    # Database & Task Queue
    database_url: str = "sqlite+aiosqlite:///./adintel.db"
    redis_url: str = "redis://redis:6379/0"
    use_celery: bool = False

    # AI / LLM Configuration
    llm_provider: str = "ollama"
    llm_base_url: str = "http://localhost:11434"
    llm_model: str = "llama3.2"

    # Browser Collection (must remain false unless explicitly authorised)
    enable_browser_collection: bool = False
    browser_concurrency: int = 2
    browser_worker_url: str = "http://localhost:3001"

    # Ingestion Controls
    max_ads_per_search: int = 250
    max_retries: int = 3
    fixtures_path: str = str(
        Path(__file__).resolve().parents[2] / "fixtures" / "astrology_ads.json"
    )


settings = Settings()
