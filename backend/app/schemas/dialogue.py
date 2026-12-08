"""Strict AI-isolated dialogue request, structured model output, and response schemas."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

EmotionalTone = Literal[
    "calm",
    "guarded",
    "nervous",
    "defensive",
    "distressed",
    "cooperative",
    "hostile",
    "evasive",
    "breaking",
]

SuggestedExpression = Literal[
    "neutral",
    "frown",
    "wide_eyed",
    "clenched",
    "averted_gaze",
    "relieved",
    "smirk",
    "trembling",
]

AnimationCue = Literal[
    "idle_breathe",
    "lean_forward",
    "lean_back",
    "head_shake",
    "nod",
    "glances_away",
    "hand_gesture",
    "tense_posture",
]


class PermittedFact(BaseModel):
    """Allowlisted fact a character is permitted to know in this interrogation context."""

    model_config = ConfigDict(extra="forbid")

    factId: str = Field(min_length=1, max_length=128)
    statement: str = Field(min_length=1, max_length=500)
    alreadyDisclosed: bool
    minTrust: float | None = Field(default=None, ge=0.0, le=100.0)
    minStress: float | None = Field(default=None, ge=0.0, le=100.0)
    requiredEvidenceIds: list[str] = Field(default_factory=list)


class PresentedEvidenceSummary(BaseModel):
    """Evidence summary visible to the interrogated character."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=128)
    name: str = Field(min_length=1, max_length=160)
    category: str = Field(min_length=1, max_length=64)
    summary: str = Field(min_length=1, max_length=500)


class CharacterProfileContext(BaseModel):
    """Isolated character personality & live emotional state (never ground-truth solution)."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    occupation: str = Field(min_length=1, max_length=120)
    personality: str = Field(min_length=1, max_length=400)
    speakingStyle: str = Field(min_length=1, max_length=400)
    emotionalState: str = Field(min_length=1, max_length=64)
    trust: float = Field(ge=0.0, le=100.0)
    stress: float = Field(ge=0.0, le=100.0)
    cooperation: float = Field(ge=0.0, le=100.0)
    voicePitch: float | None = Field(default=None, ge=0.5, le=2.0)


class DialogueRequest(BaseModel):
    """Strict AI-isolated dialogue request matching shared/schemas/dialogue.schema.json."""

    model_config = ConfigDict(extra="forbid")

    caseId: str = Field(min_length=1, max_length=64)
    sessionId: str | None = Field(default=None, max_length=128)
    characterId: str = Field(min_length=1, max_length=128)
    characterProfile: CharacterProfileContext
    permittedFacts: list[PermittedFact] = Field(default_factory=list, max_length=50)
    interviewSummary: str = Field(default="", max_length=2000)
    playerQuestion: str = Field(min_length=1, max_length=600)
    presentedEvidence: list[PresentedEvidenceSummary] = Field(default_factory=list, max_length=20)
    disclosureRules: list[dict[str, Any]] = Field(default_factory=list, max_length=30)
    turnNumber: int = Field(ge=1, le=1000)


class StructuredDialogueOutput(BaseModel):
    """Exact JSON structure required from Groq LLM completions."""

    model_config = ConfigDict(extra="forbid")

    dialogue_text: str = Field(min_length=1, max_length=1500)
    disclosed_fact_ids: list[str] = Field(default_factory=list)
    emotional_tone: EmotionalTone
    suggested_expression: SuggestedExpression
    animation_cue: AnimationCue


class DialogueResponse(BaseModel):
    """Verified interrogation response returned by POST /api/v1/dialogue/respond."""

    model_config = ConfigDict(extra="forbid")

    dialogue_text: str = Field(min_length=1, max_length=1500)
    disclosed_fact_ids: list[str] = Field(default_factory=list)
    emotional_tone: EmotionalTone
    suggested_expression: SuggestedExpression
    animation_cue: AnimationCue
    trust_delta: float = Field(ge=-30.0, le=30.0)
    stress_delta: float = Field(ge=-30.0, le=30.0)
    cooperation_delta: float = Field(ge=-30.0, le=30.0)
    provider: Literal["rule_based", "groq", "cached"]
    fallback_used: bool
    rejected_fact_ids: list[str] | None = None
    warnings: list[str] | None = None
