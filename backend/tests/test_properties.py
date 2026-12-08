"""Hypothesis property-based tests for sanitizer, ID validation, and dialogue invariants."""

from __future__ import annotations

import asyncio
import json

from hypothesis import given, settings
from hypothesis import strategies as st

from app.core.security import sanitize_text, validate_safe_id
from app.providers.guardrails import (
    sanitize_and_isolate_context,
    validate_and_verify_dialogue_output,
)
from app.providers.rule_based import RuleBasedDialogueProvider
from app.schemas.dialogue import DialogueRequest
from tests.conftest import sample_dialogue_payload


@given(raw=st.text(max_size=1500), max_len=st.integers(min_value=1, max_value=400))
@settings(max_examples=75)
def test_sanitize_text_bounds_idempotence_and_control_char_removal(
    raw: str, max_len: int
) -> None:
    cleaned = sanitize_text(raw, max_length=max_len)
    assert len(cleaned) <= max_len
    assert sanitize_text(cleaned, max_length=max_len) == cleaned
    for ch in cleaned:
        assert ord(ch) >= 32 or ch == "\n"
        assert ch not in "\u200b\u200c\u200d\u202e\ufeff"


@given(
    prefix=st.text(min_size=0, max_size=10),
    bad_tok=st.sampled_from(["..", "/", "\\", "%", " ", "\x00", ".json"]),
    suffix=st.text(min_size=0, max_size=10),
)
@settings(max_examples=60)
def test_validate_safe_id_rejects_traversal_and_unsafe_chars(
    prefix: str, bad_tok: str, suffix: str
) -> None:
    candidate = f"{prefix}{bad_tok}{suffix}"
    try:
        validate_safe_id(candidate)
    except ValueError:
        return
    raise AssertionError(f"Unsafe id unexpectedly accepted: {candidate!r}")


@given(
    valid_id=st.from_regex(r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,30}$", fullmatch=True),
)
@settings(max_examples=50)
def test_validate_safe_id_accepts_valid_identifiers(valid_id: str) -> None:
    assert validate_safe_id(valid_id) == valid_id


@given(
    claimed_facts=st.lists(st.text(min_size=1, max_size=40), max_size=6),
    dialogue_body=st.text(min_size=1, max_size=400),
    tone=st.sampled_from(
        ["calm", "guarded", "nervous", "defensive", "cooperative", "evasive"]
    ),
    expr=st.sampled_from(["neutral", "frown", "averted_gaze", "clenched"]),
    cue=st.sampled_from(["idle_breathe", "lean_back", "glances_away", "nod"]),
)
@settings(max_examples=60)
def test_output_verifier_never_leaks_unpermitted_facts(
    claimed_facts: list[str],
    dialogue_body: str,
    tone: str,
    expr: str,
    cue: str,
) -> None:
    req = DialogueRequest.model_validate(sample_dialogue_payload())
    ctx = sanitize_and_isolate_context(req)

    candidate = json.dumps(
        {
            "dialogue_text": dialogue_body,
            "disclosed_fact_ids": claimed_facts,
            "emotional_tone": tone,
            "suggested_expression": expr,
            "animation_cue": cue,
        }
    )
    verified, rejected, _warnings = validate_and_verify_dialogue_output(
        candidate, ctx, max_output_length=500
    )
    if verified is None:
        # Whenever any unpermitted fact or invalid output is supplied, nothing leaks.
        for fid in claimed_facts:
            if fid not in ctx.eligible_fact_ids and sanitize_text(dialogue_body, max_length=500):
                assert fid in rejected or len(_warnings) > 0
    else:
        assert len(verified.dialogue_text) <= 500
        assert len(verified.disclosed_fact_ids) <= ctx.max_facts_per_turn
        assert set(verified.disclosed_fact_ids).issubset(ctx.eligible_fact_ids)


@given(
    question=st.text(min_size=1, max_size=300),
    trust=st.floats(min_value=0.0, max_value=100.0, allow_nan=False, allow_infinity=False),
    stress=st.floats(min_value=0.0, max_value=100.0, allow_nan=False, allow_infinity=False),
)
@settings(max_examples=50)
def test_rule_based_provider_determinism_and_allowlist_invariant(
    question: str,
    trust: float,
    stress: float,
) -> None:
    payload = sample_dialogue_payload(playerQuestion=question)
    payload["characterProfile"]["trust"] = trust
    payload["characterProfile"]["stress"] = stress
    req = DialogueRequest.model_validate(payload)
    ctx = sanitize_and_isolate_context(req)

    provider = RuleBasedDialogueProvider(max_output_length=500)
    out1 = asyncio.run(provider.generate_dialogue(ctx))
    out2 = asyncio.run(provider.generate_dialogue(ctx))

    assert out1 == out2
    assert 1 <= len(out1.dialogue_text) <= 500
    assert set(out1.disclosed_fact_ids).issubset(ctx.eligible_fact_ids)
