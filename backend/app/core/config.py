"""Application settings loaded from environment variables with safe defaults."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import AliasChoices, Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[2]
REPO_ROOT = BACKEND_ROOT.parent
DEFAULT_DB_PATH = BACKEND_ROOT / "app" / "database" / "paradox.db"
DEFAULT_CASE_PACKS_DIR = BACKEND_ROOT / "app" / "data" / "case_packs"
DEFAULT_PUBLIC_CASE_PACKS_DIR = REPO_ROOT / "frontend" / "public" / "case-packs"
DEFAULT_SHARED_SCHEMAS_DIR = REPO_ROOT / "shared" / "schemas"
DEFAULT_SHARED_FIXTURES_DIR = REPO_ROOT / "shared" / "fixtures"


class Settings(BaseSettings):
    """Runtime configuration for PARADOX FastAPI backend."""

    model_config = SettingsConfigDict(
        env_file=str(REPO_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "PARADOX — The Art of Deception API"
    app_version: str = "0.1.0"
    environment: str = Field(
        default="development",
        validation_alias=AliasChoices("ENVIRONMENT", "PARADOX_ENV"),
    )
    debug: bool = False
    log_level: str = "INFO"

    allowed_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:4173",
            "http://127.0.0.1:4173",
        ]
    )
    max_request_body_bytes: int = 524_288  # 512 KB

    database_url: str = f"sqlite:///{DEFAULT_DB_PATH}"

    groq_api_key: SecretStr | None = None
    groq_model: str = "openai/gpt-oss-20b"
    groq_timeout_seconds: float = Field(
        default=8.0,
        validation_alias=AliasChoices("GROQ_TIMEOUT_SECONDS", "REQUEST_TIMEOUT_SECONDS"),
    )
    groq_max_retries: int = 2
    groq_backoff_base_seconds: float = 0.25
    groq_max_output_tokens: int = 450

    ai_daily_global_quota: int = 500
    ai_session_quota: int = Field(
        default=30,
        validation_alias=AliasChoices("AI_SESSION_QUOTA", "AI_SESSION_BUDGET"),
    )
    rate_limit_requests_per_minute: int = Field(
        default=60,
        validation_alias=AliasChoices("RATE_LIMIT_REQUESTS_PER_MINUTE", "RATE_LIMIT_PER_MINUTE"),
    )
    rate_limit_window_seconds: int = 60

    circuit_breaker_failure_threshold: int = 3
    circuit_breaker_cooldown_seconds: float = 60.0

    cache_ttl_seconds: int = 300
    cache_max_entries: int = 256

    max_question_length: int = 500
    max_interview_summary_length: int = 1200
    max_dialogue_output_length: int = 1200
    max_narrative_input_length: int = 1500
    max_narrative_output_length: int = 1800

    case_packs_dir: Path = DEFAULT_CASE_PACKS_DIR
    public_case_packs_dir: Path = DEFAULT_PUBLIC_CASE_PACKS_DIR
    shared_schemas_dir: Path = DEFAULT_SHARED_SCHEMAS_DIR
    shared_fixtures_dir: Path = DEFAULT_SHARED_FIXTURES_DIR

    @field_validator("groq_api_key", mode="before")
    @classmethod
    def _normalize_api_key(cls, value: object) -> object:
        if value is None:
            return None
        if isinstance(value, SecretStr):
            raw = value.get_secret_value().strip()
            return SecretStr(raw) if raw else None
        if isinstance(value, str):
            stripped = value.strip()
            return SecretStr(stripped) if stripped else None
        return value

    @field_validator("groq_model", mode="before")
    @classmethod
    def _normalize_model(cls, value: object) -> str:
        if isinstance(value, str) and value.strip():
            return value.strip()
        return "openai/gpt-oss-20b"

    @field_validator("allowed_origins", mode="before")
    @classmethod
    def _parse_allowed_origins(cls, value: object) -> list[str]:
        if isinstance(value, list):
            return [str(v).strip() for v in value if str(v).strip()]
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return []
            if stripped.startswith("["):
                parsed = json.loads(stripped)
                if isinstance(parsed, list):
                    return [str(v).strip() for v in parsed if str(v).strip()]
            return [item.strip() for item in stripped.split(",") if item.strip()]
        raise ValueError("ALLOWED_ORIGINS must be a list or comma-separated string")

    @field_validator("database_url", mode="before")
    @classmethod
    def _resolve_sqlite_path(cls, value: object) -> object:
        if isinstance(value, str) and value.startswith("sqlite:///"):
            path = value.removeprefix("sqlite:///")
            if path != ":memory:" and not Path(path).is_absolute():
                return "sqlite:///" + str((REPO_ROOT / path).resolve())
        return value

    @property
    def has_groq_key(self) -> bool:
        """Return True only when a non-empty Groq API key is configured."""
        return self.groq_api_key is not None and bool(self.groq_api_key.get_secret_value())


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached runtime Settings instance."""
    return Settings()
