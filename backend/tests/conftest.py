"""Shared pytest fixtures and deterministic Groq mocks."""

from __future__ import annotations

import copy
import json
import sys
from pathlib import Path
from types import SimpleNamespace
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402


class FakeCompletions:
    """Async fake matching `client.chat.completions.create(...)`."""

    def __init__(self, outcomes: list[Any]) -> None:
        self._outcomes = list(outcomes)
        self.calls: list[dict[str, Any]] = []

    async def create(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        if not self._outcomes:
            raise RuntimeError("No mocked Groq outcome remaining")
        outcome = self._outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        if callable(outcome):
            outcome = outcome(kwargs)
            if isinstance(outcome, Exception):
                raise outcome
        return SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content=outcome))]
        )


class FakeGroqClient:
    """Fake AsyncGroq client recording all calls and returning scripted outcomes."""

    def __init__(self, outcomes: list[Any]) -> None:
        self.completions = FakeCompletions(outcomes)
        self.chat = SimpleNamespace(completions=self.completions)


def load_sample_case() -> dict[str, Any]:
    """Load the verified Chapter 1 case fixture as a fresh mutable dict."""
    sample_path = REPO_ROOT / "shared" / "fixtures" / "sample_case.json"
    if not sample_path.is_file():
        sample_path = BACKEND_DIR / "app" / "data" / "case_packs" / "ch01_clockmakers_chime.json"
    return copy.deepcopy(json.loads(sample_path.read_text(encoding="utf-8")))


def load_shared_schema(filename: str) -> dict[str, Any]:
    """Load a canonical JSON Schema from shared/schemas/."""
    schema_path = REPO_ROOT / "shared" / "schemas" / filename
    return json.loads(schema_path.read_text(encoding="utf-8"))


def make_test_settings(tmp_path: Path, **overrides: Any) -> Settings:
    """Create isolated Settings without reading root .env or sharing SQLite files."""
    defaults: dict[str, Any] = {
        "_env_file": None,
        "database_url": f"sqlite:///{tmp_path / 'test_paradox.db'}",
        "groq_api_key": None,
        "groq_model": "llama-3.1-8b-instant",
        "groq_backoff_base_seconds": 0.001,
        "groq_timeout_seconds": 2.0,
        "groq_max_retries": 2,
        "ai_daily_global_quota": 50,
        "ai_session_quota": 10,
        "rate_limit_requests_per_minute": 120,
        "circuit_breaker_failure_threshold": 3,
        "circuit_breaker_cooldown_seconds": 60.0,
        "case_packs_dir": BACKEND_DIR / "app" / "data" / "case_packs",
        "shared_schemas_dir": REPO_ROOT / "shared" / "schemas",
        "shared_fixtures_dir": REPO_ROOT / "shared" / "fixtures",
    }
    defaults.update(overrides)
    return Settings(**defaults)


def make_test_app(
    tmp_path: Path,
    *,
    groq_outcomes: list[Any] | None = None,
    **setting_overrides: Any,
) -> tuple[Any, FakeGroqClient | None]:
    """Build a fresh FastAPI app + optional FakeGroqClient for isolated testing."""
    settings = make_test_settings(tmp_path, **setting_overrides)
    fake_client = FakeGroqClient(groq_outcomes) if groq_outcomes is not None else None
    app = create_app(settings=settings, groq_client=fake_client)
    return app, fake_client


def sample_dialogue_payload(**overrides: Any) -> dict[str, Any]:
    """Build a valid DialogueRequest payload matching dialogue.schema.json."""
    payload: dict[str, Any] = {
        "caseId": "ch01_clockmakers_chime",
        "sessionId": "sess-test-001",
        "characterId": "char_julian_knox",
        "characterProfile": {
            "name": "Julian Knox",
            "occupation": "Senior Horology Apprentice",
            "personality": "Composed, meticulous, quietly resentful.",
            "speakingStyle": "Measured, formal cadence.",
            "emotionalState": "guarded",
            "trust": 45,
            "stress": 55,
            "cooperation": 55,
            "voicePitch": 0.92,
        },
        "permittedFacts": [
            {
                "factId": "fact_audit_threat",
                "statement": "Arthur scheduled a morning audit of the workshop invoices.",
                "alreadyDisclosed": False,
                "minStress": 45,
            },
            {
                "factId": "fact_uv_ledger_forgeries",
                "statement": "The UV markings carry Julian's bench stamp JK-07.",
                "alreadyDisclosed": False,
                "requiredEvidenceIds": ["ev_embezzlement_ledger"],
            },
        ],
        "interviewSummary": "Asked Julian about his location at 22:18.",
        "playerQuestion": "Did Arthur warn you about an audit of the workshop invoices?",
        "presentedEvidence": [],
        "disclosureRules": [
            {
                "factId": "fact_audit_threat",
                "conditionType": "stress_threshold",
                "minStress": 45,
            },
            {
                "factId": "fact_uv_ledger_forgeries",
                "conditionType": "evidence_presented",
                "requiredEvidenceIds": ["ev_embezzlement_ledger"],
            },
        ],
        "turnNumber": 1,
    }
    payload.update(overrides)
    return payload
