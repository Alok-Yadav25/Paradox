"""Tests for structural, timeline, evidence reachability, and unique-culprit checks."""

from __future__ import annotations

from pathlib import Path

from app.validators.case_validator import CaseValidator
from tests.conftest import REPO_ROOT, load_sample_case


def _validator() -> CaseValidator:
    return CaseValidator(shared_schemas_dir=REPO_ROOT / "shared" / "schemas")


def test_valid_sample_case_passes(tmp_path: Path) -> None:
    _ = tmp_path
    case_data = load_sample_case()
    result = _validator().validate(case_data)
    assert result.valid is True
    assert result.errors == []
    assert result.metrics.reachableEvidenceCount == 5


def test_detects_timeline_cycle_and_order_mismatch() -> None:
    case_data = load_sample_case()
    # Flip order of evt_study_assault and evt_clock_tampering timestamps and add a cycle.
    case_data["canonicalTimeline"][2]["timestamp"] = "22:30"
    case_data["canonicalTimeline"][3]["timestamp"] = "22:22"
    case_data["knowledgeGraph"]["edges"].append(
        {
            "id": "edge_cycle",
            "source": "node_evt_tamper",
            "target": "node_evt_assault",
            "type": "OCCURRED_BEFORE",
        }
    )

    result = _validator().validate(case_data)
    assert result.valid is False
    codes = {issue.code for issue in result.errors}
    assert "TIMELINE_OUT_OF_ORDER" in codes
    assert "TIMELINE_CYCLE" in codes


def test_detects_unreachable_required_evidence_deadlock() -> None:
    case_data = load_sample_case()
    # Create a cycle: brass_key requires stained_cufflink inside the locked conservatory.
    for ev in case_data["evidence"]:
        if ev["id"] == "ev_brass_key":
            ev["discoveryCondition"] = {
                "type": "unlock",
                "requiredEvidenceIds": ["ev_stained_cufflink"],
            }

    result = _validator().validate(case_data)
    assert result.valid is False
    codes = {issue.code for issue in result.errors}
    assert "UNREACHABLE_REQUIRED_EVIDENCE" in codes


def test_detects_misleading_required_evidence() -> None:
    case_data = load_sample_case()
    case_data["proofConditions"]["requiredEvidenceIds"].append("ev_muddy_bootprint")

    result = _validator().validate(case_data)
    assert result.valid is False
    assert any(err.code == "MISLEADING_REQUIRED_EVIDENCE" for err in result.errors)


def test_detects_non_unique_culprit_and_truthful_alibi() -> None:
    case_data = load_sample_case()
    case_data["decisiveDeductions"][0]["implicatesCharacterId"] = "char_elena_rostova"
    case_data["decisiveDeductions"][1]["disprovesCharacterIds"].append("char_julian_knox")
    case_data["testimonies"][0]["isTruthful"] = True
    case_data["testimonies"][0]["contradictionIds"] = []

    result = _validator().validate(case_data)
    assert result.valid is False
    codes = {issue.code for issue in result.errors}
    assert "NON_UNIQUE_CULPRIT_IMPLICATION" in codes
    assert "CULPRIT_DISPROVED_BY_DEDUCTION" in codes
    assert "CULPRIT_HAS_TRUTHFUL_ALIBI" in codes


def test_detects_culprit_absent_from_opportunity_event() -> None:
    case_data = load_sample_case()
    case_data["canonicalTimeline"][2]["participantIds"] = ["vic_arthur_vance"]

    result = _validator().validate(case_data)
    assert result.valid is False
    assert any(err.code == "CULPRIT_ABSENT_FROM_OPPORTUNITY" for err in result.errors)
