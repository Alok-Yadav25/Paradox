"""Orchestrates dialogue isolation, caching, quota, circuit breaker, and fallback."""

from __future__ import annotations

import hashlib
import json
import logging
from typing import Any

from app.core.resilience import CircuitBreaker, TTLLRUCache
from app.database.repository import QuotaRepository, ResponseCacheRepository
from app.providers.base import IsolatedDialogueContext
from app.providers.groq_provider import (
    GroqDialogueProvider,
    GroqGuardrailRejectionError,
    GroqProviderError,
)
from app.providers.guardrails import sanitize_and_isolate_context
from app.providers.rule_based import RuleBasedDialogueProvider, compute_state_deltas
from app.schemas.dialogue import (
    DialogueRequest,
    DialogueResponse,
    StructuredDialogueOutput,
)

logger = logging.getLogger("paradox.services.dialogue")


class DialogueService:
    """Coordinates DialogueProvider execution with resilience and strict guardrails."""

    def __init__(
        self,
        *,
        rule_provider: RuleBasedDialogueProvider,
        groq_provider: GroqDialogueProvider | None,
        circuit_breaker: CircuitBreaker,
        quota_repo: QuotaRepository,
        memory_cache: TTLLRUCache[dict[str, Any]],
        db_cache: ResponseCacheRepository,
        active_model: str,
        max_question_length: int = 500,
        max_summary_length: int = 1200,
    ) -> None:
        self._rule_provider = rule_provider
        self._groq_provider = groq_provider
        self._circuit_breaker = circuit_breaker
        self._quota_repo = quota_repo
        self._memory_cache = memory_cache
        self._db_cache = db_cache
        self._active_model = active_model
        self._max_question_length = max_question_length
        self._max_summary_length = max_summary_length

    def _build_cache_key(self, context: IsolatedDialogueContext) -> str:
        payload = {
            "v": 1,
            "model": self._active_model,
            "case_id": context.case_id,
            "character_id": context.character_id,
            "emotional_state": context.character_profile.emotionalState,
            "trust": round(context.character_profile.trust, 1),
            "stress": round(context.character_profile.stress, 1),
            "cooperation": round(context.character_profile.cooperation, 1),
            "eligible_facts": [(f.factId, f.alreadyDisclosed) for f in context.eligible_facts],
            "presented_evidence": [ev.id for ev in context.presented_evidence],
            "interview_summary": context.interview_summary,
            "player_question": context.player_question,
            "turn_number": context.turn_number,
        }
        raw = json.dumps(payload, sort_keys=True, ensure_ascii=True).encode("utf-8")
        return hashlib.sha256(raw).hexdigest()

    def _from_cached_payload(
        self,
        cached: dict[str, Any],
        context: IsolatedDialogueContext,
        deltas: tuple[float, float, float],
    ) -> DialogueResponse | None:
        try:
            structured = StructuredDialogueOutput.model_validate(cached)
        except Exception:
            return None
        if not set(structured.disclosed_fact_ids).issubset(context.eligible_fact_ids):
            return None
        return DialogueResponse(
            dialogue_text=structured.dialogue_text,
            disclosed_fact_ids=structured.disclosed_fact_ids,
            emotional_tone=structured.emotional_tone,
            suggested_expression=structured.suggested_expression,
            animation_cue=structured.animation_cue,
            trust_delta=deltas[0],
            stress_delta=deltas[1],
            cooperation_delta=deltas[2],
            provider="cached",
            fallback_used=False,
        )

    async def respond(self, request: DialogueRequest) -> DialogueResponse:
        """Process an interrogation turn safely with isolated context and offline fallback."""
        context = sanitize_and_isolate_context(
            request,
            max_question_length=self._max_question_length,
            max_summary_length=self._max_summary_length,
        )

        # Prompt injection detected: never forward to Groq or spend quota.
        if context.injection_detected:
            fallback = await self._rule_provider.generate_dialogue(context)
            deltas = compute_state_deltas(context, fallback.disclosed_fact_ids)
            return DialogueResponse(
                dialogue_text=fallback.dialogue_text,
                disclosed_fact_ids=fallback.disclosed_fact_ids,
                emotional_tone=fallback.emotional_tone,
                suggested_expression=fallback.suggested_expression,
                animation_cue=fallback.animation_cue,
                trust_delta=deltas[0],
                stress_delta=deltas[1],
                cooperation_delta=deltas[2],
                provider="rule_based",
                fallback_used=True,
                warnings=["prompt_injection_detected"],
            )

        cache_key = self._build_cache_key(context)
        mem_hit = self._memory_cache.get(cache_key)
        if mem_hit is not None:
            deltas = compute_state_deltas(context, list(mem_hit.get("disclosed_fact_ids", [])))
            cached_resp = self._from_cached_payload(mem_hit, context, deltas)
            if cached_resp is not None:
                return cached_resp

        db_hit = self._db_cache.get(cache_key, kind="dialogue")
        if db_hit is not None:
            self._memory_cache.set(cache_key, db_hit)
            deltas = compute_state_deltas(context, list(db_hit.get("disclosed_fact_ids", [])))
            cached_resp = self._from_cached_payload(db_hit, context, deltas)
            if cached_resp is not None:
                return cached_resp

        warnings: list[str] = []
        rejected_fact_ids: list[str] | None = None

        if self._groq_provider is None:
            warnings.append("offline_mode_no_api_key")
        elif not self._circuit_breaker.allow_request():
            warnings.append("circuit_breaker_open")
        else:
            quota_ok, quota_reason = self._quota_repo.try_consume_ai_quota(context.session_id)
            if not quota_ok:
                warnings.append(quota_reason or "quota_exhausted")
            else:
                try:
                    ai_output = await self._groq_provider.generate_dialogue(context)
                    self._circuit_breaker.record_success()
                    payload = ai_output.model_dump()
                    self._memory_cache.set(cache_key, payload)
                    self._db_cache.set(cache_key, kind="dialogue", payload=payload)
                    deltas = compute_state_deltas(context, ai_output.disclosed_fact_ids)
                    return DialogueResponse(
                        dialogue_text=ai_output.dialogue_text,
                        disclosed_fact_ids=ai_output.disclosed_fact_ids,
                        emotional_tone=ai_output.emotional_tone,
                        suggested_expression=ai_output.suggested_expression,
                        animation_cue=ai_output.animation_cue,
                        trust_delta=deltas[0],
                        stress_delta=deltas[1],
                        cooperation_delta=deltas[2],
                        provider="groq",
                        fallback_used=False,
                    )
                except GroqProviderError as exc:
                    self._circuit_breaker.record_failure()
                    warnings.append(exc.reason)
                except GroqGuardrailRejectionError as exc:
                    warnings.append(exc.reason)
                    if exc.rejected_fact_ids:
                        rejected_fact_ids = exc.rejected_fact_ids
                except Exception:
                    self._circuit_breaker.record_failure()
                    warnings.append("groq_unexpected_failure")

        fallback_out = await self._rule_provider.generate_dialogue(context)
        deltas = compute_state_deltas(context, fallback_out.disclosed_fact_ids)
        return DialogueResponse(
            dialogue_text=fallback_out.dialogue_text,
            disclosed_fact_ids=fallback_out.disclosed_fact_ids,
            emotional_tone=fallback_out.emotional_tone,
            suggested_expression=fallback_out.suggested_expression,
            animation_cue=fallback_out.animation_cue,
            trust_delta=deltas[0],
            stress_delta=deltas[1],
            cooperation_delta=deltas[2],
            provider="rule_based",
            fallback_used=True,
            rejected_fact_ids=rejected_fact_ids,
            warnings=warnings or None,
        )
