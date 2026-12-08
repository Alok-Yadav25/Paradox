"""Case validation request and result schemas aligned with validation.schema.json."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class ValidationIssue(BaseModel):
    """Single validation error or warning."""

    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=1)
    path: str
    message: str = Field(min_length=1)
    severity: Literal["error", "warning"]


class CaseValidationMetrics(BaseModel):
    """Summary counts computed during case validation."""

    model_config = ConfigDict(extra="forbid")

    suspectCount: int = Field(ge=0)
    evidenceCount: int = Field(ge=0)
    reachableEvidenceCount: int = Field(ge=0)
    decisiveDeductionCount: int = Field(ge=0)
    timelineEventCount: int = Field(ge=0)
    graphNodeCount: int = Field(ge=0)
    graphEdgeCount: int = Field(ge=0)


class CaseValidationRequest(BaseModel):
    """Request payload for POST /api/v1/cases/validate."""

    model_config = ConfigDict(extra="forbid")

    caseData: dict[str, Any]
    strictGraphChecks: bool = True


class CaseValidationResult(BaseModel):
    """Validation report returned by POST /api/v1/cases/validate."""

    model_config = ConfigDict(extra="forbid")

    valid: bool
    errors: list[ValidationIssue] = Field(default_factory=list)
    warnings: list[ValidationIssue] = Field(default_factory=list)
    metrics: CaseValidationMetrics
