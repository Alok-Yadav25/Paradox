"""Application state container and FastAPI dependency providers."""

from __future__ import annotations

import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from fastapi import HTTPException, Request

from app.core.config import DEFAULT_CASE_PACKS_DIR, Settings
from app.core.resilience import CircuitBreaker, SlidingWindowRateLimiter, TTLLRUCache
from app.core.security import get_client_identifier
from app.database.repository import QuotaRepository, ResponseCacheRepository
from app.database.session import create_db_engine, create_session_factory, init_db
from app.providers.groq_provider import GroqDialogueProvider
from app.providers.rule_based import RuleBasedDialogueProvider
from app.services.case_pack_service import CasePackService
from app.services.connection_service import ConnectionChecker
from app.services.dialogue_service import DialogueService
from app.services.narrative_service import NarrativeService
from app.validators.case_validator import CaseValidator


@dataclass
class AppContainer:
    """Holds initialized singletons for a FastAPI app instance."""

    settings: Settings
    started_at: float
    circuit_breaker: CircuitBreaker
    rate_limiter: SlidingWindowRateLimiter
    quota_repo: QuotaRepository
    case_validator: CaseValidator
    case_pack_service: CasePackService
    dialogue_service: DialogueService
    narrative_service: NarrativeService
    connection_checker: ConnectionChecker


def build_container(settings: Settings, *, groq_client: Any | None = None) -> AppContainer:
    """Construct isolated service container for production or tests."""
    engine = create_db_engine(settings.database_url)
    init_db(engine)
    session_factory = create_session_factory(engine)

    quota_repo = QuotaRepository(
        session_factory,
        global_daily_limit=settings.ai_daily_global_quota,
        session_limit=settings.ai_session_quota,
    )
    db_cache = ResponseCacheRepository(session_factory, ttl_seconds=settings.cache_ttl_seconds)
    dialogue_mem_cache: TTLLRUCache[dict[str, Any]] = TTLLRUCache(
        max_entries=settings.cache_max_entries,
        ttl_seconds=float(settings.cache_ttl_seconds),
    )
    narrative_mem_cache: TTLLRUCache[dict[str, Any]] = TTLLRUCache(
        max_entries=settings.cache_max_entries,
        ttl_seconds=float(settings.cache_ttl_seconds),
    )

    circuit_breaker = CircuitBreaker(
        failure_threshold=settings.circuit_breaker_failure_threshold,
        cooldown_seconds=settings.circuit_breaker_cooldown_seconds,
    )
    rate_limiter = SlidingWindowRateLimiter(
        max_requests=settings.rate_limit_requests_per_minute,
        window_seconds=float(settings.rate_limit_window_seconds),
    )

    rule_provider = RuleBasedDialogueProvider(max_output_length=settings.max_dialogue_output_length)
    groq_provider: GroqDialogueProvider | None = None
    if settings.has_groq_key and settings.groq_api_key is not None:
        groq_provider = GroqDialogueProvider(
            api_key=settings.groq_api_key.get_secret_value(),
            model=settings.groq_model,
            timeout_seconds=settings.groq_timeout_seconds,
            max_retries=settings.groq_max_retries,
            backoff_base_seconds=settings.groq_backoff_base_seconds,
            max_output_tokens=settings.groq_max_output_tokens,
            max_output_length=settings.max_dialogue_output_length,
            client=groq_client,
        )

    active_model = settings.groq_model if groq_provider is not None else "rule-based-offline-v1"

    case_validator = CaseValidator(shared_schemas_dir=settings.shared_schemas_dir)
    extra_case_pack_dirs: tuple[Path | None, ...] = (
        (settings.public_case_packs_dir,)
        if settings.case_packs_dir.resolve() == DEFAULT_CASE_PACKS_DIR.resolve()
        else ()
    )
    case_pack_service = CasePackService(
        case_packs_dir=settings.case_packs_dir,
        validator=case_validator,
        extra_case_pack_dirs=extra_case_pack_dirs,
        fallback_fixtures_dir=settings.shared_fixtures_dir,
    )
    dialogue_service = DialogueService(
        rule_provider=rule_provider,
        groq_provider=groq_provider,
        circuit_breaker=circuit_breaker,
        quota_repo=quota_repo,
        memory_cache=dialogue_mem_cache,
        db_cache=db_cache,
        active_model=active_model,
        max_question_length=settings.max_question_length,
        max_summary_length=settings.max_interview_summary_length,
    )
    narrative_service = NarrativeService(
        groq_provider=groq_provider,
        circuit_breaker=circuit_breaker,
        quota_repo=quota_repo,
        memory_cache=narrative_mem_cache,
        db_cache=db_cache,
        active_model=active_model,
        max_input_length=settings.max_narrative_input_length,
        max_output_length=settings.max_narrative_output_length,
    )

    return AppContainer(
        settings=settings,
        started_at=time.monotonic(),
        circuit_breaker=circuit_breaker,
        rate_limiter=rate_limiter,
        quota_repo=quota_repo,
        case_validator=case_validator,
        case_pack_service=case_pack_service,
        dialogue_service=dialogue_service,
        narrative_service=narrative_service,
        connection_checker=ConnectionChecker(settings),
    )


def get_container(request: Request) -> AppContainer:
    """Retrieve initialized AppContainer from FastAPI app state."""
    return request.app.state.container  # type: ignore[no-any-return]


def enforce_rate_limit(request: Request, session_id: str | None = None) -> None:
    """Enforce sliding-window rate limits per client IP and optional session."""
    container = get_container(request)
    headers = {k.lower(): v for k, v in request.headers.items()}
    client_host = request.client.host if request.client else None
    client_key = get_client_identifier(headers, client_host)
    bucket_key = f"{client_key}:{session_id}" if session_id else client_key

    result = container.rate_limiter.check(bucket_key)
    if not result.allowed:
        retry_after = max(1, int(round(result.retry_after_seconds)))
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded. Please retry shortly.",
            headers={"Retry-After": str(retry_after)},
        )
