"""Capability and quota status schemas (never exposing secrets)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class QuotaSummary(BaseModel):
    """Remaining global daily and optional session AI request quotas."""

    model_config = ConfigDict(extra="forbid")

    global_daily_limit: int = Field(ge=0)
    global_daily_used: int = Field(ge=0)
    global_daily_remaining: int = Field(ge=0)
    session_limit: int = Field(ge=0)
    session_used: int | None = Field(default=None, ge=0)
    session_remaining: int | None = Field(default=None, ge=0)
    quota_enforced: bool


class CircuitBreakerSummary(BaseModel):
    """Current AI circuit breaker status."""

    model_config = ConfigDict(extra="forbid")

    state: Literal["closed", "open", "half_open"]
    consecutive_failures: int = Field(ge=0)
    cooldown_remaining_seconds: float = Field(ge=0.0)


class CapabilitiesResponse(BaseModel):
    """Public capability metadata for client feature negotiation."""

    model_config = ConfigDict(extra="forbid")

    service: str
    version: str
    ai_provider: Literal["groq", "rule_based"]
    ai_available: bool
    active_model: str
    offline_fallback_active: bool
    remaining_session_quota: int | None = Field(default=None, ge=0)
    circuit_breaker: CircuitBreakerSummary
    quota: QuotaSummary
    features: list[str]
