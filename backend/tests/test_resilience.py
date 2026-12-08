"""Tests for timeouts, 429 retries, circuit breaker, quotas, and rate limiting."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path

import groq
import httpx
from fastapi.testclient import TestClient

from app.core.resilience import CircuitBreaker, CircuitState
from app.providers.groq_provider import GroqDialogueProvider, GroqProviderError
from app.providers.guardrails import sanitize_and_isolate_context
from app.schemas.dialogue import DialogueRequest
from tests.conftest import FakeGroqClient, make_test_app, sample_dialogue_payload


def _make_rate_limit_error() -> groq.RateLimitError:
    req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    resp = httpx.Response(status_code=429, request=req)
    return groq.RateLimitError("Rate limit exceeded", response=resp, body=None)


def _make_status_error(status: int) -> groq.APIStatusError:
    req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    resp = httpx.Response(status_code=status, request=req)
    return groq.APIStatusError(f"HTTP {status}", response=resp, body=None)


def test_groq_retries_on_429_and_succeeds_with_exponential_backoff() -> None:
    valid_json = json.dumps(
        {
            "dialogue_text": "Only routine invoices—nothing irregular.",
            "disclosed_fact_ids": ["fact_audit_threat"],
            "emotional_tone": "guarded",
            "suggested_expression": "frown",
            "animation_cue": "lean_back",
        }
    )
    fake_client = FakeGroqClient(
        [_make_rate_limit_error(), _make_rate_limit_error(), valid_json]
    )
    delays: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        delays.append(seconds)

    provider = GroqDialogueProvider(
        api_key="gsk_test_key_123456",
        max_retries=2,
        backoff_base_seconds=0.25,
        client=fake_client,
        sleep_fn=fake_sleep,
    )
    ctx = sanitize_and_isolate_context(DialogueRequest.model_validate(sample_dialogue_payload()))
    output = asyncio.run(provider.generate_dialogue(ctx))
    assert output.disclosed_fact_ids == ["fact_audit_threat"]
    assert delays == [0.25, 0.5]


def test_groq_non_retryable_401_fails_without_retry() -> None:
    fake_client = FakeGroqClient([_make_status_error(401), "should_not_reach"])
    delays: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        delays.append(seconds)

    provider = GroqDialogueProvider(
        api_key="gsk_test_key_123456",
        max_retries=2,
        backoff_base_seconds=0.25,
        client=fake_client,
        sleep_fn=fake_sleep,
    )
    ctx = sanitize_and_isolate_context(DialogueRequest.model_validate(sample_dialogue_payload()))
    try:
        asyncio.run(provider.generate_dialogue(ctx))
        raise AssertionError("Expected GroqProviderError")
    except GroqProviderError as exc:
        assert exc.retryable is False
    assert len(fake_client.completions.calls) == 1
    assert delays == []


def test_timeout_falls_back_gracefully(tmp_path: Path) -> None:
    req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    timeout_exc = groq.APITimeoutError(request=req)
    app, fake_client = make_test_app(
        tmp_path,
        groq_api_key="gsk_valid_test_key_123456",
        groq_max_retries=1,
        groq_outcomes=[timeout_exc, timeout_exc],
    )
    client = TestClient(app)

    resp = client.post("/api/v1/dialogue/respond", json=sample_dialogue_payload())
    assert resp.status_code == 200
    body = resp.json()
    assert body["provider"] == "rule_based"
    assert body["fallback_used"] is True
    assert "groq_timeout" in (body.get("warnings") or [])
    assert fake_client is not None
    assert len(fake_client.completions.calls) == 2


def test_circuit_breaker_state_transitions_and_app_integration(tmp_path: Path) -> None:
    now = [100.0]
    cb = CircuitBreaker(failure_threshold=2, cooldown_seconds=30.0, clock=lambda: now[0])

    assert cb.snapshot().state == CircuitState.CLOSED
    assert cb.allow_request() is True
    cb.record_failure()
    assert cb.snapshot().state == CircuitState.CLOSED
    cb.record_failure()
    assert cb.snapshot().state == CircuitState.OPEN
    assert cb.allow_request() is False

    now[0] += 30.0
    assert cb.allow_request() is True
    assert cb.snapshot().state == CircuitState.HALF_OPEN
    # Only one concurrent probe permitted during HALF_OPEN
    assert cb.allow_request() is False
    cb.record_failure()
    assert cb.snapshot().state == CircuitState.OPEN

    now[0] += 31.0
    assert cb.allow_request() is True
    cb.record_success()
    assert cb.snapshot().state == CircuitState.CLOSED

    # App-level circuit breaker opening after consecutive Groq 429s
    err = _make_rate_limit_error()
    app, fake_client = make_test_app(
        tmp_path,
        groq_api_key="gsk_valid_test_key_123456",
        groq_max_retries=0,
        circuit_breaker_failure_threshold=2,
        groq_outcomes=[err, err, "should_not_be_called"],
    )
    client = TestClient(app)

    r1 = client.post("/api/v1/dialogue/respond", json=sample_dialogue_payload(turnNumber=1))
    r2 = client.post("/api/v1/dialogue/respond", json=sample_dialogue_payload(turnNumber=2))
    r3 = client.post("/api/v1/dialogue/respond", json=sample_dialogue_payload(turnNumber=3))
    assert r1.json()["provider"] == "rule_based"
    assert r2.json()["provider"] == "rule_based"
    assert r3.json()["provider"] == "rule_based"
    assert "circuit_breaker_open" in (r3.json().get("warnings") or [])
    assert fake_client is not None
    assert len(fake_client.completions.calls) == 2

    caps = client.get("/api/v1/capabilities").json()
    assert caps["circuit_breaker"]["state"] == "open"
    assert caps["ai_available"] is False
    assert caps["offline_fallback_active"] is True


def test_sqlite_quota_exhaustion_disables_ai_and_falls_back(tmp_path: Path) -> None:
    ok_json = json.dumps(
        {
            "dialogue_text": "I answered your question already.",
            "disclosed_fact_ids": [],
            "emotional_tone": "guarded",
            "suggested_expression": "neutral",
            "animation_cue": "idle_breathe",
        }
    )
    app, fake_client = make_test_app(
        tmp_path,
        groq_api_key="gsk_valid_test_key_123456",
        ai_session_quota=1,
        ai_daily_global_quota=10,
        groq_outcomes=[ok_json, ok_json],
    )
    client = TestClient(app)

    r1 = client.post("/api/v1/dialogue/respond", json=sample_dialogue_payload(turnNumber=1))
    assert r1.status_code == 200
    assert r1.json()["provider"] == "groq"

    caps = client.get("/api/v1/capabilities?session_id=sess-test-001").json()
    assert caps["quota"]["session_remaining"] == 0
    assert caps["ai_available"] is False
    assert caps["offline_fallback_active"] is True

    r2 = client.post("/api/v1/dialogue/respond", json=sample_dialogue_payload(turnNumber=2))
    assert r2.status_code == 200
    assert r2.json()["provider"] == "rule_based"
    assert r2.json()["fallback_used"] is True
    assert "session_quota_exhausted" in (r2.json().get("warnings") or [])
    assert fake_client is not None
    assert len(fake_client.completions.calls) == 1


def test_quota_store_error_fails_closed_for_ai(tmp_path: Path) -> None:
    app, fake_client = make_test_app(
        tmp_path,
        groq_api_key="gsk_valid_test_key_123456",
        groq_outcomes=["should_not_run"],
    )
    from sqlalchemy.exc import SQLAlchemyError

    # Break SQLite session factory to simulate quota DB unavailability.
    container = app.state.container

    def failing_factory() -> object:
        raise SQLAlchemyError("db locked")

    container.quota_repo._session_factory = failing_factory  # type: ignore[assignment]
    client = TestClient(app)

    caps = client.get("/api/v1/capabilities").json()
    assert caps["quota"]["quota_enforced"] is False
    assert caps["ai_available"] is False
    assert caps["offline_fallback_active"] is True

    resp = client.post("/api/v1/dialogue/respond", json=sample_dialogue_payload())
    assert resp.status_code == 200
    assert resp.json()["provider"] == "rule_based"
    assert resp.json()["fallback_used"] is True
    assert "quota_store_unavailable" in (resp.json().get("warnings") or [])
    assert fake_client is not None
    assert len(fake_client.completions.calls) == 0


def test_rate_limiter_returns_429_with_retry_after(tmp_path: Path) -> None:
    app, _ = make_test_app(tmp_path, rate_limit_requests_per_minute=2)
    client = TestClient(app)

    assert client.get("/api/v1/case-packs").status_code == 200
    assert client.get("/api/v1/case-packs").status_code == 200
    limited = client.get("/api/v1/case-packs")
    assert limited.status_code == 429
    assert "retry-after" in limited.headers
    assert limited.json()["error"]["code"] == "http_429"
