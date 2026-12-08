"""Case pack metadata schemas for verified case pack endpoints."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class CasePackSummary(BaseModel):
    """Metadata summary for a verified playable case pack."""

    model_config = ConfigDict(extra="forbid")

    caseId: str
    title: str
    subtitle: str | None = None
    synopsis: str | None = None
    chapter: int = Field(ge=1)
    mode: str
    difficulty: str
    themePreset: str | None = None
    suspectCount: int = Field(ge=0)
    evidenceCount: int = Field(ge=0)


class CasePackListResponse(BaseModel):
    """Collection of verified case pack summaries."""

    model_config = ConfigDict(extra="forbid")

    cases: list[CasePackSummary]
    total: int = Field(ge=0)
