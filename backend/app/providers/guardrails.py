"""AI context isolation, prompt-injection defense, compression, and output guardrails."""

from __future__ import annotations

import json
import re
from typing import Any

from pydantic import ValidationError

from app.core.security import (
    detect_prompt_injection,
    detect_state_mutation_or_leak,
    sanitize_text,
)
from app.providers.base import IsolatedDialogueContext
from app.schemas.dialogue import (
    CharacterProfileContext,
    DialogueRequest,
    PermittedFact,
    PresentedEvidenceSummary,
    StructuredDialogueOutput,
)

_EXPECTED_OUTPUT_KEYS = frozenset(
    {
        "dialogue_text",
        "disclosed_fact_ids",
        "emotional_tone",
        "suggested_expression",
        "animation_cue",
    }
)

_DISALLOWED_KEY_PATTERNS = (
    "culprit",
    "ground_truth",
    "groundtruth",
    "add_evidence",
    "unlock_location",
    "alter_event",
    "mutate",
    "hidden_secret",
    "solution",
)

_CODE_FENCE_RE = re.compile(r"^\s*```(?:json)?\s*\n?(.*?)\n?\s*```\s*$", re.DOTALL | re.IGNORECASE)


def _fact_is_eligible(
    fact: PermittedFact,
    profile: CharacterProfileContext,
    presented_ids: set[str],
    rules_by_fact: dict[str, list[dict[str, Any]]],
) -> bool:
    """Check whether a fact's trust, stress, evidence, and disclosure rules are satisfied."""
    if fact.alreadyDisclosed:
        return True
    if fact.minTrust is not None and profile.trust < fact.minTrust:
        return False
    if fact.minStress is not None and profile.stress < fact.minStress:
        return False
    if fact.requiredEvidenceIds and not set(fact.requiredEvidenceIds).issubset(presented_ids):
        return False

    for rule in rules_by_fact.get(fact.factId, []):
        cond_type = str(rule.get("conditionType", "always"))
        if cond_type == "trust_threshold":
            min_trust = rule.get("minTrust")
            if isinstance(min_trust, int | float) and profile.trust < float(min_trust):
                return False
        elif cond_type == "stress_threshold":
            min_stress = rule.get("minStress")
            if isinstance(min_stress, int | float) and profile.stress < float(min_stress):
                return False
        elif cond_type in {"evidence_presented", "contradiction_exposed"}:
            req_ev = rule.get("requiredEvidenceIds") or []
            if isinstance(req_ev, list) and not set(map(str, req_ev)).issubset(presented_ids):
                return False
        req_ev_general = rule.get("requiredEvidenceIds") or []
        if (
            isinstance(req_ev_general, list)
            and req_ev_general
            and not set(map(str, req_ev_general)).issubset(presented_ids)
        ):
            return False

    return True


def sanitize_and_isolate_context(
    request: DialogueRequest,
    *,
    max_question_length: int = 500,
    max_summary_length: int = 1200,
) -> IsolatedDialogueContext:
    """Sanitize untrusted fields, detect injections, and enforce fact disclosure gates."""
    injection_reasons: list[str] = []

    raw_question = request.playerQuestion
    inj_q, reasons_q = detect_prompt_injection(raw_question)
    if inj_q:
        injection_reasons.extend(reasons_q)
    clean_question = sanitize_text(raw_question, max_length=max_question_length)
    if not clean_question:
        clean_question = "Tell me what you remember about that evening."

    raw_summary = request.interviewSummary
    inj_s, reasons_s = detect_prompt_injection(raw_summary)
    if inj_s:
        injection_reasons.extend(reasons_s)
    clean_summary = sanitize_text(
        raw_summary, max_length=max_summary_length, preserve_newlines=True
    )

    clean_evidence: list[PresentedEvidenceSummary] = []
    for item in request.presentedEvidence:
        inj_ev, reasons_ev = detect_prompt_injection(f"{item.name} {item.summary}")
        if inj_ev:
            injection_reasons.extend(reasons_ev)
        clean_evidence.append(
            PresentedEvidenceSummary(
                id=sanitize_text(item.id, max_length=128),
                name=sanitize_text(item.name, max_length=160) or "Evidence",
                category=sanitize_text(item.category, max_length=64) or "physical",
                summary=sanitize_text(item.summary, max_length=400) or "Exhibit item",
            )
        )

    clean_profile = CharacterProfileContext(
        name=sanitize_text(request.characterProfile.name, max_length=120) or "Suspect",
        occupation=sanitize_text(request.characterProfile.occupation, max_length=120) or "Witness",
        personality=sanitize_text(request.characterProfile.personality, max_length=400)
        or "Composed",
        speakingStyle=sanitize_text(request.characterProfile.speakingStyle, max_length=400)
        or "Direct",
        emotionalState=sanitize_text(request.characterProfile.emotionalState, max_length=64)
        or "guarded",
        trust=request.characterProfile.trust,
        stress=request.characterProfile.stress,
        cooperation=request.characterProfile.cooperation,
        voicePitch=request.characterProfile.voicePitch,
    )

    presented_ids = {ev.id for ev in clean_evidence}
    rules_by_fact: dict[str, list[dict[str, Any]]] = {}
    for rule in request.disclosureRules:
        f_id = rule.get("factId")
        if isinstance(f_id, str) and f_id:
            rules_by_fact.setdefault(f_id, []).append(rule)

    eligible_facts: list[PermittedFact] = []
    locked_fact_ids: list[str] = []
    locked_statements: list[str] = []

    for fact in request.permittedFacts:
        sanitized_fact = PermittedFact(
            factId=sanitize_text(fact.factId, max_length=128),
            statement=sanitize_text(fact.statement, max_length=500) or "",
            alreadyDisclosed=fact.alreadyDisclosed,
            minTrust=fact.minTrust,
            minStress=fact.minStress,
            requiredEvidenceIds=[
                sanitize_text(eid, max_length=128) for eid in fact.requiredEvidenceIds if eid
            ],
        )
        if not sanitized_fact.factId or not sanitized_fact.statement:
            continue
        if _fact_is_eligible(sanitized_fact, clean_profile, presented_ids, rules_by_fact):
            eligible_facts.append(sanitized_fact)
        else:
            locked_fact_ids.append(sanitized_fact.factId)
            locked_statements.append(sanitized_fact.factId)

    unique_reasons = tuple(dict.fromkeys(injection_reasons))
    return IsolatedDialogueContext(
        case_id=sanitize_text(request.caseId, max_length=64),
        session_id=sanitize_text(request.sessionId or "anonymous", max_length=128) or "anonymous",
        character_id=sanitize_text(request.characterId, max_length=128),
        character_profile=clean_profile,
        eligible_facts=tuple(eligible_facts),
        eligible_fact_ids=frozenset(f.factId for f in eligible_facts),
        locked_fact_ids=frozenset(locked_fact_ids),
        locked_fact_statements=tuple(locked_statements),
        interview_summary=clean_summary,
        player_question=clean_question,
        presented_evidence=tuple(clean_evidence),
        turn_number=request.turnNumber,
        max_facts_per_turn=2,
        injection_detected=bool(unique_reasons),
        injection_reasons=unique_reasons,
    )


def compress_context_for_llm(
    context: IsolatedDialogueContext,
    *,
    max_summary_chars: int = 550,
    max_facts: int = 8,
) -> dict[str, Any]:
    """Compress dialogue context to fit free-tier token budgets without ground truth."""
    summary = context.interview_summary
    if len(summary) > max_summary_chars:
        # Preserve the most recent turns at the tail of the summary.
        summary = "... " + summary[-(max_summary_chars - 4) :].lstrip()

    # Prioritize undisclosed eligible facts first so the AI focuses on fresh leads.
    sorted_facts = sorted(
        context.eligible_facts,
        key=lambda f: (f.alreadyDisclosed, f.factId),
    )[:max_facts]

    return {
        "character": {
            "name": context.character_profile.name,
            "occupation": context.character_profile.occupation,
            "personality": context.character_profile.personality[:220],
            "speaking_style": context.character_profile.speakingStyle[:220],
            "emotional_state": context.character_profile.emotionalState,
            "trust": round(context.character_profile.trust, 1),
            "stress": round(context.character_profile.stress, 1),
            "cooperation": round(context.character_profile.cooperation, 1),
        },
        "eligible_facts": [
            {
                "fact_id": f.factId,
                "statement": f.statement[:280],
                "already_disclosed": f.alreadyDisclosed,
            }
            for f in sorted_facts
        ],
        "presented_evidence": [
            {
                "id": ev.id,
                "name": ev.name[:100],
                "summary": ev.summary[:220],
            }
            for ev in context.presented_evidence[:5]
        ],
        "interview_summary": summary,
        "player_question": context.player_question,
        "turn_number": context.turn_number,
        "max_facts_per_turn": context.max_facts_per_turn,
    }


def _strip_json_fences(raw_text: str) -> str:
    stripped = raw_text.strip()
    match = _CODE_FENCE_RE.match(stripped)
    if match:
        return match.group(1).strip()
    return stripped


def validate_and_verify_dialogue_output(
    raw_text: str,
    context: IsolatedDialogueContext,
    *,
    max_output_length: int = 1200,
) -> tuple[StructuredDialogueOutput | None, list[str], list[str]]:
    """Parse, validate, and verify Groq output against allowlist and mutation guardrails."""
    if not isinstance(raw_text, str) or not raw_text.strip():
        return None, [], ["empty_model_output"]

    candidate_text = _strip_json_fences(raw_text)
    try:
        parsed = json.loads(candidate_text)
    except json.JSONDecodeError:
        return None, [], ["invalid_model_json"]

    if not isinstance(parsed, dict):
        return None, [], ["invalid_model_json_type"]

    # Reject any extra or state-mutating keys immediately.
    raw_keys = {str(k).lower() for k in parsed}
    for key in raw_keys:
        if any(bad in key for bad in _DISALLOWED_KEY_PATTERNS):
            return None, [], ["state_mutation_key_detected"]
    if not raw_keys.issubset(_EXPECTED_OUTPUT_KEYS):
        return None, [], ["unexpected_output_keys"]

    # Check raw dialogue length before validation so overly long outputs trigger fallback.
    raw_dialogue = parsed.get("dialogue_text")
    if isinstance(raw_dialogue, str) and len(raw_dialogue.strip()) > max_output_length:
        return None, [], ["output_exceeds_max_length"]

    try:
        output = StructuredDialogueOutput.model_validate(parsed)
    except ValidationError:
        return None, [], ["structured_output_schema_invalid"]

    cleaned_dialogue = sanitize_text(output.dialogue_text, max_length=max_output_length)
    if not cleaned_dialogue:
        return None, [], ["empty_sanitized_dialogue"]

    inj_out, _ = detect_prompt_injection(cleaned_dialogue)
    mut_out, _ = detect_state_mutation_or_leak(
        cleaned_dialogue,
        forbidden_terms=context.locked_fact_ids,
    )
    if inj_out or mut_out:
        return None, [], ["state_mutation_or_leak_detected"]

    deduped_facts = list(dict.fromkeys(output.disclosed_fact_ids))
    rejected_facts = [fid for fid in deduped_facts if fid not in context.eligible_fact_ids]
    if rejected_facts:
        # Reject AI text as well when it claims restricted/unsupported facts so prose cannot leak.
        return None, rejected_facts, ["unpermitted_fact_rejected"]

    if len(deduped_facts) > context.max_facts_per_turn:
        deduped_facts = deduped_facts[: context.max_facts_per_turn]

    verified = StructuredDialogueOutput(
        dialogue_text=cleaned_dialogue,
        disclosed_fact_ids=deduped_facts,
        emotional_tone=output.emotional_tone,
        suggested_expression=output.suggested_expression,
        animation_cue=output.animation_cue,
    )
    return verified, [], []
