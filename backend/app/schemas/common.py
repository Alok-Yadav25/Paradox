"""Common response schemas for health and sanitized errors."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class HealthResponse(BaseModel):
    """Health check response payload."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["ok", "degraded"]
    service: str
    version: str
    uptime_seconds: float = Field(ge=0.0)


class ErrorDetail(BaseModel):
    """Sanitized error object without internal stack traces or secrets."""

    model_config = ConfigDict(extra="forbid")

    code: str
    message: str
    request_id: str
    details: list[dict[str, str]] | None = None


class ErrorResponse(BaseModel):
    """Envelope returned on client or server errors."""

    model_config = ConfigDict(extra="forbid")

    error: ErrorDetail
