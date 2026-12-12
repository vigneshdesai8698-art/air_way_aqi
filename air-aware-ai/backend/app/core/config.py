"""Application settings and environment configuration."""

from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Typed environment settings with safe local defaults."""

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "AirAware AI"
    environment: str = "development"
    backend_port: int = 8000
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    jwt_secret: str = "dev-only-insecure-secret-override-in-production-32chars"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440

    database_url: str = ""
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""

    openmeteo_enabled: bool = True
    openaq_api_key: str = ""
    cpcb_api_key: str = ""
    cpcb_resource_id: str = "3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69"
    waqi_token: str = ""

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    alert_webhook_url: str = ""

    upload_dir: str = str(BASE_DIR / "uploads")
    max_upload_bytes: int = 5 * 1024 * 1024  # 5 MB
    cache_ttl_seconds: int = 300  # 5 min fresh cache
    stale_ttl_seconds: int = 7200  # 2 hour stale fallback window

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def effective_database_url(self) -> str:
        raw = (self.database_url or "").strip()
        if not raw:
            db_path = (BASE_DIR / "airaware.db").as_posix()
            return f"sqlite+aiosqlite:///{db_path}"
        if raw.startswith("postgres://"):
            return raw.replace("postgres://", "postgresql+asyncpg://", 1)
        if raw.startswith("postgresql://") and "+asyncpg" not in raw and "+psycopg" not in raw:
            return raw.replace("postgresql://", "postgresql+asyncpg://", 1)
        return raw


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
