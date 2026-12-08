"""Base DialogueProvider contract and isolated interrogation context."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field

from app.schemas.dialogue import (
    CharacterProfileContext,
    PermittedFact,
    PresentedEvidenceSummary,
    StructuredDialogueOutput,
)


@dataclass(frozen=True)
class IsolatedDialogueContext:
    """Strictly isolated character interrogation context (never contains ground truth)."""

    case_id: str
    session_id: str
    character_id: str
    character_profile: CharacterProfileContext
    eligible_facts: tuple[PermittedFact, ...]
    eligible_fact_ids: frozenset[str]
    locked_fact_ids: frozenset[str]
    locked_fact_statements: tuple[str, ...]
    interview_summary: str
    player_question: str
    presented_evidence: tuple[PresentedEvidenceSummary, ...]
    turn_number: int
    max_facts_per_turn: int = 2
    injection_detected: bool = False
    injection_reasons: tuple[str, ...] = field(default_factory=tuple)


class DialogueProvider(ABC):
    """Abstract interface for interchangeable online/offline dialogue engines."""

    provider_name: str = "base"

    @abstractmethod
    async def generate_raw(self, context: IsolatedDialogueContext) -> str:
        """Generate raw JSON text or structured response string from isolated context."""

    @abstractmethod
    async def generate_dialogue(self, context: IsolatedDialogueContext) -> StructuredDialogueOutput:
        """Generate a validated StructuredDialogueOutput from isolated context."""
