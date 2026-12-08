"""Schemas for narrative atmosphere polish endpoint."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

NarrativeMood = Literal["tense", "melancholic", "urgent", "reflective", "eerie"]

_TONE_TO_MOOD: dict[str, NarrativeMood] = {
    "neo-noir": "tense",
    "noir": "tense",
    "tense": "tense",
    "melancholic": "melancholic",
    "somber": "melancholic",
    "urgent": "urgent",
    "reflective": "reflective",
    "eerie": "eerie",
}


class NarrativeEnhanceRequest(BaseModel):
    """Request payload for optional neo-noir narrative atmosphere polish."""

    model_config = ConfigDict(extra="forbid")

    caseId: str | None = Field(default=None, max_length=64)
    sessionId: str | None = Field(default=None, max_length=128)
    sceneTitle: str = Field(default="Scene", min_length=1, max_length=160)
    baseText: str | None = Field(default=None, min_length=1, max_length=1500)
    text: str | None = Field(default=None, min_length=1, max_length=1500)
    themePreset: Literal[
        "midnight-noir",
        "crimson-incident",
        "winter-silence",
        "archive",
        "high-contrast",
    ] = "midnight-noir"
    mood: NarrativeMood = "tense"
    tone: str | None = Field(default=None, max_length=64)
    locationName: str | None = Field(default=None, max_length=120)
    weather: str | None = Field(default=None, max_length=120)
    tensionLevel: float = Field(default=50.0, ge=0.0, le=100.0)

    @model_validator(mode="after")
    def _validate_text_present(self) -> NarrativeEnhanceRequest:
        candidate = self.baseText if self.baseText is not None else self.text
        if not candidate or not candidate.strip():
            raise ValueError("Either baseText or text must be provided.")
        if self.baseText is None:
            self.baseText = candidate
        if self.tone and self.mood == "tense":
            mapped = _TONE_TO_MOOD.get(self.tone.strip().lower())
            if mapped is not None:
                self.mood = mapped
        return self


class NarrativeEnhanceResponse(BaseModel):
    """Polished atmospheric text with provider and fallback provenance."""

    model_config = ConfigDict(extra="forbid")

    enhanced_text: str = Field(min_length=1, max_length=1800)
    mood_tags: list[str] = Field(default_factory=list)
    provider: Literal["groq", "rule_based", "cached"]
    fallback_used: bool
    warnings: list[str] = Field(default_factory=list)
