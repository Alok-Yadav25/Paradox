"""FastAPI v1 endpoints for capabilities, validation, dialogue, narrative, and case packs."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from app.api.deps import AppContainer, enforce_rate_limit, get_container
from app.core.resilience import CircuitState
from app.schemas.capabilities import (
    CapabilitiesResponse,
    CircuitBreakerSummary,
    QuotaSummary,
)
from app.schemas.case_pack import CasePackListResponse
from app.schemas.dialogue import DialogueRequest, DialogueResponse
from app.schemas.narrative import NarrativeEnhanceRequest, NarrativeEnhanceResponse
from app.schemas.validation import CaseValidationRequest, CaseValidationResult
from app.services.case_pack_service import CasePackNotFoundError, InvalidCaseIdError
from app.services.connection_service import ConnectionCheck

router = APIRouter(prefix="/api/v1", tags=["v1"])


@router.get(
    "/capabilities",
    response_model=CapabilitiesResponse,
    response_model_exclude_none=True,
)
async def get_capabilities(
    session_id: str | None = Query(default=None, max_length=128),
    container: AppContainer = Depends(get_container),
) -> CapabilitiesResponse:
    """Return AI availability, active model, circuit breaker, and quota status without secrets."""
    cb_snap = container.circuit_breaker.snapshot()
    quota_snap = container.quota_repo.get_status(session_id=session_id)
    has_key = container.settings.has_groq_key

    session_ok = quota_snap.session_remaining is None or quota_snap.session_remaining > 0
    ai_available = (
        has_key
        and cb_snap.state != CircuitState.OPEN
        and quota_snap.quota_enforced
        and quota_snap.global_daily_remaining > 0
        and session_ok
    )

    return CapabilitiesResponse(
        service="paradox-backend",
        version=container.settings.app_version,
        ai_provider="groq" if has_key else "rule_based",
        ai_available=ai_available,
        active_model=container.settings.groq_model if has_key else "rule-based-offline-v1",
        offline_fallback_active=not ai_available,
        remaining_session_quota=quota_snap.session_remaining,
        circuit_breaker=CircuitBreakerSummary(
            state=cb_snap.state.value,
            consecutive_failures=cb_snap.consecutive_failures,
            cooldown_remaining_seconds=cb_snap.cooldown_remaining_seconds,
        ),
        quota=QuotaSummary(
            global_daily_limit=quota_snap.global_daily_limit,
            global_daily_used=quota_snap.global_daily_used,
            global_daily_remaining=quota_snap.global_daily_remaining,
            session_limit=quota_snap.session_limit,
            session_used=quota_snap.session_used,
            session_remaining=quota_snap.session_remaining,
            quota_enforced=quota_snap.quota_enforced,
        ),
        features=["case_validation", "dialogue", "narrative_enhance", "case_packs"],
    )


@router.post("/cases/validate", response_model=CaseValidationResult)
async def validate_case(
    payload: CaseValidationRequest,
    request: Request,
    container: AppContainer = Depends(get_container),
) -> CaseValidationResult:
    """Validate a submitted case against structural, timeline, reachability, and culprit rules."""
    enforce_rate_limit(request)
    return container.case_validator.validate(
        payload.caseData,
        strict_graph_checks=payload.strictGraphChecks,
    )


@router.post("/narrative/enhance", response_model=NarrativeEnhanceResponse)
async def enhance_narrative(
    payload: NarrativeEnhanceRequest,
    request: Request,
    container: AppContainer = Depends(get_container),
) -> NarrativeEnhanceResponse:
    """Polish scene prose using Groq when available, falling back deterministically offline."""
    enforce_rate_limit(request, session_id=payload.sessionId)
    return await container.narrative_service.enhance(payload)


@router.post(
    "/dialogue/respond",
    response_model=DialogueResponse,
    response_model_exclude_none=True,
)
async def respond_dialogue(
    payload: DialogueRequest,
    request: Request,
    container: AppContainer = Depends(get_container),
) -> DialogueResponse:
    """Generate a guarded, allowlist-verified interrogation response."""
    enforce_rate_limit(request, session_id=payload.sessionId)
    return await container.dialogue_service.respond(payload)


@router.get(
    "/case-packs",
    response_model=CasePackListResponse,
    response_model_exclude_none=True,
)
async def list_case_packs(
    request: Request,
    container: AppContainer = Depends(get_container),
) -> CasePackListResponse:
    """List verified local case packs."""
    enforce_rate_limit(request)
    return container.case_pack_service.list_case_packs()


@router.get("/case-packs/{case_id:path}")
async def get_case_pack(
    case_id: str,
    request: Request,
    container: AppContainer = Depends(get_container),
) -> dict[str, Any]:
    """Serve a single verified case pack by strict ID with path-traversal protection."""
    enforce_rate_limit(request)
    try:
        return container.case_pack_service.get_case_pack(case_id)
    except InvalidCaseIdError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except CasePackNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/ai/check", response_model=ConnectionCheck)
async def check_ai_connection(
    request: Request, container: AppContainer = Depends(get_container)
) -> ConnectionCheck:
    """Verify server credentials and model access; never generate text or return a key."""
    enforce_rate_limit(request)
    return await container.connection_checker.check()
