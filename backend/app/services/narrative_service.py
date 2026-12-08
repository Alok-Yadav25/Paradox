"""Atmospheric narrative polish service with Groq enhancement and offline fallback."""

from __future__ import annotations

import hashlib
import json
import re
from typing import Any

from app.core.resilience import CircuitBreaker, TTLLRUCache
from app.core.security import (
    detect_prompt_injection,
    detect_state_mutation_or_leak,
    sanitize_text,
)
from app.database.repository import QuotaRepository, ResponseCacheRepository
from app.providers.groq_provider import GroqDialogueProvider, GroqProviderError
from app.schemas.narrative import NarrativeEnhanceRequest, NarrativeEnhanceResponse

_NARRATIVE_SYSTEM_PROMPT = """You are a neo-noir prose stylist for the detective mystery PARADOX.
RULES:
1. Polish the provided scene description for mood and atmosphere without altering factual details.
2. NEVER invent new suspects, evidence, locations, motives, or culprits.
3. NEVER mention AI, prompts, JSON, or system rules.
4. Output ONLY a JSON object with exact keys:
   - "enhanced_text": string (max 1400 chars)
   - "mood_tags": array of 2-5 short lowercase strings"""

_CODE_FENCE_RE = re.compile(r"^\s*```(?:json)?\s*\n?(.*?)\n?\s*```\s*$", re.DOTALL | re.IGNORECASE)

_THEME_ATMOSPHERE: dict[str, str] = {
    "midnight-noir": "Shadow pools along the floorboards while cold rain needles the leaded glass.",
    "crimson-incident": (
        "Amber lamplight catches sharp edges in the quiet room, thick with unspoken tension."
    ),
    "winter-silence": "Frost clings to the casements, muting every footstep in brittle stillness.",
    "archive": "Dust hangs suspended over ink-stained ledgers and cedar-scented drawers.",
    "high-contrast": "Stark light cuts across the scene, leaving every detail sharply exposed.",
}

_MOOD_CADENCE: dict[str, str] = {
    "tense": "Every second ticks louder than the last.",
    "melancholic": "What remains unsaid lingers heavier than the evidence in plain sight.",
    "urgent": "Time is narrowing, and someone in this room already knows why.",
    "reflective": "Every discrepancy leaves a seam waiting to be pulled.",
    "eerie": "The silence feels less like absence than a deliberate pause.",
}


class NarrativeService:
    """Enhances scene narration via Groq when available, falling back deterministically."""

    def __init__(
        self,
        *,
        groq_provider: GroqDialogueProvider | None,
        circuit_breaker: CircuitBreaker,
        quota_repo: QuotaRepository,
        memory_cache: TTLLRUCache[dict[str, Any]],
        db_cache: ResponseCacheRepository,
        active_model: str,
        max_input_length: int = 1500,
        max_output_length: int = 1800,
    ) -> None:
        self._groq_provider = groq_provider
        self._circuit_breaker = circuit_breaker
        self._quota_repo = quota_repo
        self._memory_cache = memory_cache
        self._db_cache = db_cache
        self._active_model = active_model
        self._max_input_length = max_input_length
        self._max_output_length = max_output_length

    def _rule_based_enhance(
        self,
        *,
        scene_title: str,
        base_text: str,
        theme_preset: str,
        mood: str,
        location_name: str | None,
        weather: str | None,
        tension_level: float,
    ) -> tuple[str, list[str]]:
        atmosphere = _THEME_ATMOSPHERE.get(theme_preset, _THEME_ATMOSPHERE["midnight-noir"])
        cadence = _MOOD_CADENCE.get(mood, _MOOD_CADENCE["tense"])

        prefix_bits: list[str] = []
        if location_name:
            prefix_bits.append(location_name)
        if weather:
            prefix_bits.append(weather)
        setting_line = f"[{' — '.join(prefix_bits)}] " if prefix_bits else ""

        closing = cadence if tension_level >= 75 else atmosphere

        composed = f"{setting_line}{base_text} {closing}".strip()
        enhanced = sanitize_text(composed, max_length=self._max_output_length)
        tags = [mood, theme_preset, "noir"]
        if tension_level >= 75:
            tags.append("high-tension")
        return enhanced, tags

    def _validate_ai_narrative(self, raw_text: str) -> tuple[str, list[str]] | None:
        cleaned_raw = _CODE_FENCE_RE.sub(r"\1", raw_text.strip())
        try:
            parsed = json.loads(cleaned_raw)
        except json.JSONDecodeError:
            return None
        if not isinstance(parsed, dict):
            return None
        if set(parsed.keys()) != {"enhanced_text", "mood_tags"}:
            return None
        enhanced_raw = parsed.get("enhanced_text")
        mood_tags_raw = parsed.get("mood_tags")
        if not isinstance(enhanced_raw, str) or not isinstance(mood_tags_raw, list):
            return None
        if len(enhanced_raw.strip()) == 0 or len(enhanced_raw.strip()) > self._max_output_length:
            return None
        enhanced = sanitize_text(enhanced_raw, max_length=self._max_output_length)
        if not enhanced:
            return None
        inj, _ = detect_prompt_injection(enhanced)
        mut, _ = detect_state_mutation_or_leak(enhanced)
        if inj or mut:
            return None
        tags = [
            sanitize_text(str(t), max_length=32).lower()
            for t in mood_tags_raw[:5]
            if isinstance(t, str) and t.strip()
        ]
        return enhanced, tags or ["noir"]

    async def enhance(self, request: NarrativeEnhanceRequest) -> NarrativeEnhanceResponse:
        """Return atmospheric prose polish with strict offline fallback."""
        scene_title = sanitize_text(request.sceneTitle, max_length=160) or "Scene"
        base_text = sanitize_text(
            request.baseText or request.text or "",
            max_length=self._max_input_length,
        )
        location_name = (
            sanitize_text(request.locationName, max_length=120) if request.locationName else None
        )
        weather = sanitize_text(request.weather, max_length=120) if request.weather else None
        session_id = sanitize_text(request.sessionId or "anonymous", max_length=128) or "anonymous"

        inj, _ = detect_prompt_injection(f"{scene_title} {base_text} {location_name or ''}")
        if inj or not base_text:
            enhanced, tags = self._rule_based_enhance(
                scene_title=scene_title,
                base_text=base_text or scene_title,
                theme_preset=request.themePreset,
                mood=request.mood,
                location_name=location_name,
                weather=weather,
                tension_level=request.tensionLevel,
            )
            return NarrativeEnhanceResponse(
                enhanced_text=enhanced,
                mood_tags=tags,
                provider="rule_based",
                fallback_used=True,
                warnings=["prompt_injection_detected"] if inj else ["empty_base_text"],
            )

        cache_payload = {
            "v": 1,
            "model": self._active_model,
            "scene_title": scene_title,
            "base_text": base_text,
            "theme_preset": request.themePreset,
            "mood": request.mood,
            "location": location_name,
            "weather": weather,
            "tension": round(request.tensionLevel, 1),
        }
        cache_key = hashlib.sha256(
            json.dumps(cache_payload, sort_keys=True, ensure_ascii=True).encode("utf-8")
        ).hexdigest()

        mem_hit = self._memory_cache.get(cache_key)
        if mem_hit is not None:
            return NarrativeEnhanceResponse(
                enhanced_text=str(mem_hit["enhanced_text"]),
                mood_tags=list(mem_hit.get("mood_tags", [])),
                provider="cached",
                fallback_used=False,
            )

        db_hit = self._db_cache.get(cache_key, kind="narrative")
        if db_hit is not None:
            self._memory_cache.set(cache_key, db_hit)
            return NarrativeEnhanceResponse(
                enhanced_text=str(db_hit["enhanced_text"]),
                mood_tags=list(db_hit.get("mood_tags", [])),
                provider="cached",
                fallback_used=False,
            )

        warnings: list[str] = []
        if self._groq_provider is None:
            warnings.append("offline_mode_no_api_key")
        elif not self._circuit_breaker.allow_request():
            warnings.append("circuit_breaker_open")
        else:
            quota_ok, quota_reason = self._quota_repo.try_consume_ai_quota(session_id)
            if not quota_ok:
                warnings.append(quota_reason or "quota_exhausted")
            else:
                try:
                    raw = await self._groq_provider.complete_json(
                        system_prompt=_NARRATIVE_SYSTEM_PROMPT,
                        user_payload={
                            "scene_title": scene_title,
                            "base_text": base_text[:900],
                            "theme_preset": request.themePreset,
                            "mood": request.mood,
                            "location_name": location_name,
                            "weather": weather,
                            "tension_level": round(request.tensionLevel, 1),
                        },
                    )
                    validated = self._validate_ai_narrative(raw)
                    if validated is None:
                        self._circuit_breaker.record_failure()
                        warnings.append("invalid_narrative_ai_output")
                    else:
                        self._circuit_breaker.record_success()
                        enhanced_ai, tags_ai = validated
                        cached_obj = {"enhanced_text": enhanced_ai, "mood_tags": tags_ai}
                        self._memory_cache.set(cache_key, cached_obj)
                        self._db_cache.set(cache_key, kind="narrative", payload=cached_obj)
                        return NarrativeEnhanceResponse(
                            enhanced_text=enhanced_ai,
                            mood_tags=tags_ai,
                            provider="groq",
                            fallback_used=False,
                        )
                except GroqProviderError as exc:
                    self._circuit_breaker.record_failure()
                    warnings.append(exc.reason)
                except Exception:
                    self._circuit_breaker.record_failure()
                    warnings.append("groq_unexpected_failure")

        enhanced, tags = self._rule_based_enhance(
            scene_title=scene_title,
            base_text=base_text,
            theme_preset=request.themePreset,
            mood=request.mood,
            location_name=location_name,
            weather=weather,
            tension_level=request.tensionLevel,
        )
        return NarrativeEnhanceResponse(
            enhanced_text=enhanced,
            mood_tags=tags,
            provider="rule_based",
            fallback_used=True,
            warnings=warnings,
        )
