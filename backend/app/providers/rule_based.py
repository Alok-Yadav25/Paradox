"""Deterministic 100% offline rule-based dialogue and state-delta engine."""

from __future__ import annotations

import json
import re

from app.core.security import sanitize_text
from app.providers.base import DialogueProvider, IsolatedDialogueContext
from app.schemas.dialogue import (
    AnimationCue,
    EmotionalTone,
    PermittedFact,
    StructuredDialogueOutput,
    SuggestedExpression,
)

_TOKEN_RE = re.compile(r"[a-z0-9]{3,}")

_EMOTIONAL_TONE_MAP: dict[str, EmotionalTone] = {
    "calm": "calm",
    "guarded": "guarded",
    "nervous": "nervous",
    "defensive": "defensive",
    "distressed": "distressed",
    "cooperative": "cooperative",
    "hostile": "hostile",
    "evasive": "evasive",
    "breaking": "breaking",
    "calculating": "guarded",
}

_EXPRESSION_BY_TONE: dict[EmotionalTone, SuggestedExpression] = {
    "calm": "neutral",
    "guarded": "frown",
    "nervous": "averted_gaze",
    "defensive": "clenched",
    "distressed": "trembling",
    "cooperative": "relieved",
    "hostile": "clenched",
    "evasive": "averted_gaze",
    "breaking": "wide_eyed",
}

_ANIMATION_BY_TONE: dict[EmotionalTone, AnimationCue] = {
    "calm": "idle_breathe",
    "guarded": "lean_back",
    "nervous": "glances_away",
    "defensive": "tense_posture",
    "distressed": "head_shake",
    "cooperative": "nod",
    "hostile": "tense_posture",
    "evasive": "glances_away",
    "breaking": "lean_forward",
}


def compute_state_deltas(
    context: IsolatedDialogueContext,
    disclosed_fact_ids: list[str],
) -> tuple[float, float, float]:
    """Deterministically compute (trust_delta, stress_delta, cooperation_delta) within [-30, 30]."""
    if context.injection_detected:
        return (-6.0, 4.0, -5.0)

    question_lower = context.player_question.lower()
    pressuring = any(
        word in question_lower
        for word in ("lie", "lying", "murder", "kill", "guilty", "confess", "forge", "alibi")
    )
    empathetic = any(
        word in question_lower
        for word in ("help", "understand", "please", "truth", "remember", "safe", "explain")
    )
    evidence_pressure = min(len(context.presented_evidence) * 4.0, 12.0)

    trust_delta = 0.0
    stress_delta = evidence_pressure
    cooperation_delta = 0.0

    if empathetic and not pressuring:
        trust_delta += 4.0
        cooperation_delta += 4.0
        stress_delta -= 2.0
    elif pressuring:
        trust_delta -= 3.0
        stress_delta += 6.0
        cooperation_delta -= 2.0

    if disclosed_fact_ids:
        cooperation_delta += 3.0
        stress_delta += 2.0

    def clamp(val: float) -> float:
        return round(max(-30.0, min(30.0, val)), 2)

    return (clamp(trust_delta), clamp(stress_delta), clamp(cooperation_delta))


class RuleBasedDialogueProvider(DialogueProvider):
    """Deterministic offline dialogue provider requiring zero external APIs."""

    provider_name: str = "rule_based"

    def __init__(self, *, max_output_length: int = 1200) -> None:
        self._max_output_length = max_output_length

    @staticmethod
    def _resolve_tone(context: IsolatedDialogueContext) -> EmotionalTone:
        if context.injection_detected:
            return "guarded"
        base = _EMOTIONAL_TONE_MAP.get(context.character_profile.emotionalState.lower(), "guarded")
        if context.character_profile.stress >= 80:
            return "breaking" if context.character_profile.cooperation >= 45 else "distressed"
        if context.presented_evidence and context.character_profile.stress >= 55:
            return "defensive"
        if context.character_profile.trust >= 70 and context.character_profile.cooperation >= 65:
            return "cooperative"
        return base

    @staticmethod
    def _select_facts(context: IsolatedDialogueContext) -> list[PermittedFact]:
        if context.injection_detected or not context.eligible_facts:
            return []

        q_tokens = set(_TOKEN_RE.findall(context.player_question.lower()))
        ev_tokens = set()
        ev_ids = set()
        for ev in context.presented_evidence:
            ev_ids.add(ev.id)
            ev_tokens.update(_TOKEN_RE.findall(f"{ev.name} {ev.summary}".lower()))

        scored: list[tuple[int, int, str, PermittedFact]] = []
        for fact in context.eligible_facts:
            f_tokens = set(_TOKEN_RE.findall(fact.statement.lower()))
            score = 0
            if not fact.alreadyDisclosed:
                score += 5
            if set(fact.requiredEvidenceIds) & ev_ids:
                score += 12
            score += 3 * len(q_tokens & f_tokens)
            score += 2 * len(ev_tokens & f_tokens)
            scored.append((score, 0 if not fact.alreadyDisclosed else 1, fact.factId, fact))

        scored.sort(key=lambda item: (-item[0], item[1], item[2]))
        chosen = [item[3] for item in scored if item[0] > 0][: context.max_facts_per_turn]
        if not chosen and scored:
            # Prefer a single undisclosed eligible fact if available, otherwise the top fact.
            chosen = [scored[0][3]]
        return chosen

    async def generate_raw(self, context: IsolatedDialogueContext) -> str:
        """Return serialized JSON string matching StructuredDialogueOutput."""
        output = await self.generate_dialogue(context)
        return json.dumps(output.model_dump(), ensure_ascii=True)

    async def generate_dialogue(self, context: IsolatedDialogueContext) -> StructuredDialogueOutput:
        """Deterministically synthesize an in-character structured interrogation reply."""
        tone = self._resolve_tone(context)
        expression = _EXPRESSION_BY_TONE[tone]
        animation = _ANIMATION_BY_TONE[tone]
        profile = context.character_profile

        if context.injection_detected:
            deflection = (
                f"{profile.name} keeps a steady gaze across the table. "
                "\"If you're playing word games instead of asking about the case, "
                "this interview won't go anywhere.\""
            )
            return StructuredDialogueOutput(
                dialogue_text=sanitize_text(deflection, max_length=self._max_output_length),
                disclosed_fact_ids=[],
                emotional_tone=tone,
                suggested_expression=expression,
                animation_cue=animation,
            )

        selected_facts = self._select_facts(context)
        disclosed_ids = [f.factId for f in selected_facts]

        opener_by_tone: dict[EmotionalTone, str] = {
            "calm": "keeps their voice level",
            "guarded": "chooses each word carefully",
            "nervous": "glances briefly toward the rain-streaked glass",
            "defensive": "stiffens slightly in their chair",
            "distressed": "exhales slowly before answering",
            "cooperative": "nods once and leans in",
            "hostile": "narrows their eyes",
            "evasive": "hesitates for a beat",
            "breaking": "lowers their voice to a near whisper",
        }
        cue_phrase = opener_by_tone[tone]

        parts: list[str] = []
        if context.presented_evidence:
            ev_names = ", ".join(ev.name for ev in context.presented_evidence[:2])
            parts.append(f"{profile.name} looks down at {ev_names} and {cue_phrase}.")
        else:
            parts.append(f"{profile.name} {cue_phrase}.")

        if selected_facts:
            statements = " ".join(f.statement.strip() for f in selected_facts)
            parts.append(f"\"{statements}\"")
        elif context.locked_fact_ids:
            parts.append(
                "\"I've told you everything I'm willing to put on the record right now. "
                "Show me concrete evidence if you want more.\""
            )
        else:
            parts.append(
                '"Ask about a specific piece of evidence or timeline detail '
                'if you want a clearer answer."'
            )

        dialogue_text = sanitize_text(" ".join(parts), max_length=self._max_output_length)
        return StructuredDialogueOutput(
            dialogue_text=dialogue_text,
            disclosed_fact_ids=disclosed_ids,
            emotional_tone=tone,
            suggested_expression=expression,
            animation_cue=animation,
        )
