"""Secure case pack loader and catalog service preventing path traversal."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from app.core.security import validate_safe_id
from app.schemas.case_pack import CasePackListResponse, CasePackSummary
from app.validators.case_validator import CaseValidator

logger = logging.getLogger("paradox.case_packs")


class InvalidCaseIdError(ValueError):
    """Raised when a requested case_id fails strict identifier validation."""


class CasePackNotFoundError(LookupError):
    """Raised when a valid case_id is not present in the verified catalog."""


class CasePackService:
    """Loads, validates, and safely serves verified JSON case packs."""

    def __init__(
        self,
        *,
        case_packs_dir: Path,
        validator: CaseValidator,
        extra_case_pack_dirs: tuple[Path | None, ...] = (),
        fallback_fixtures_dir: Path | None = None,
    ) -> None:
        self._case_packs_dir = case_packs_dir
        self._extra_case_pack_dirs = extra_case_pack_dirs
        self._fallback_fixtures_dir = fallback_fixtures_dir
        self._validator = validator

    def _allowed_dirs(self) -> list[Path]:
        dirs: list[Path] = []
        seen: set[Path] = set()
        candidates = (
            self._case_packs_dir,
            *self._extra_case_pack_dirs,
            self._fallback_fixtures_dir,
        )
        for candidate in candidates:
            if candidate is not None and candidate.exists() and candidate.is_dir():
                resolved = candidate.resolve()
                if resolved not in seen:
                    seen.add(resolved)
                    dirs.append(resolved)
        return dirs

    def _load_verified_catalog(self) -> dict[str, dict[str, Any]]:
        catalog: dict[str, dict[str, Any]] = {}
        for root_dir in self._allowed_dirs():
            for entry in sorted(root_dir.iterdir()):
                if entry.is_symlink() or not entry.is_file() or entry.suffix != ".json":
                    continue
                resolved = entry.resolve()
                if not resolved.is_relative_to(root_dir):
                    continue
                try:
                    raw = resolved.read_text(encoding="utf-8")
                    data = json.loads(raw)
                except (OSError, json.JSONDecodeError):
                    logger.warning("case_pack_unreadable", extra={"event": "case_pack_skip"})
                    continue
                if not isinstance(data, dict):
                    continue
                raw_id = data.get("caseId")
                if not isinstance(raw_id, str):
                    continue
                try:
                    case_id = validate_safe_id(raw_id, label="caseId")
                except ValueError:
                    continue
                if case_id in catalog:
                    continue
                validation = self._validator.validate(data)
                if not validation.valid:
                    logger.warning(
                        "case_pack_failed_validation",
                        extra={"event": "case_pack_invalid"},
                    )
                    continue
                catalog[case_id] = data
        return catalog

    def list_case_packs(self) -> CasePackListResponse:
        """Return summaries for all verified case packs."""
        catalog = self._load_verified_catalog()
        summaries: list[CasePackSummary] = []
        for case_id in sorted(catalog):
            case_data = catalog[case_id]
            chars = case_data.get("characters", [])
            suspects = [
                c
                for c in chars
                if isinstance(c, dict) and c.get("isSuspect", True) is not False
            ]
            evidence = case_data.get("evidence", [])
            summaries.append(
                CasePackSummary(
                    caseId=case_id,
                    title=str(case_data.get("title", case_id)),
                    subtitle=case_data.get("subtitle"),
                    synopsis=case_data.get("synopsis"),
                    chapter=int(case_data.get("chapter", 1)),
                    mode=str(case_data.get("mode", "story")),
                    difficulty=str(case_data.get("difficulty", "detective")),
                    themePreset=case_data.get("themePreset"),
                    suspectCount=len(suspects),
                    evidenceCount=len(evidence) if isinstance(evidence, list) else 0,
                )
            )
        return CasePackListResponse(cases=summaries, total=len(summaries))

    def get_case_pack(self, case_id: str) -> dict[str, Any]:
        """Return a verified case pack by strictly validated ID (no path traversal)."""
        try:
            safe_id = validate_safe_id(case_id, label="case_id")
        except ValueError as exc:
            raise InvalidCaseIdError("Invalid case identifier format.") from exc

        catalog = self._load_verified_catalog()
        case_data = catalog.get(safe_id)
        if case_data is None:
            raise CasePackNotFoundError(f"Case pack '{safe_id}' was not found.")
        return case_data
