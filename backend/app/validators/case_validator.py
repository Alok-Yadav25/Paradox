"""Structural, timeline, evidence-reachability, and unique-culprit case validator."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from datetime import datetime
from functools import lru_cache
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

from app.schemas.validation import (
    CaseValidationMetrics,
    CaseValidationResult,
    ValidationIssue,
)

_HHMM_RE = re.compile(r"^(\d{1,2}):(\d{2})(?::(\d{2}))?$")


def parse_comparable_time(raw: str) -> float | None:
    """Parse HH:MM[:SS] or ISO-8601 timestamp into comparable seconds."""
    if not isinstance(raw, str):
        return None
    stripped = raw.strip()
    match = _HHMM_RE.fullmatch(stripped)
    if match:
        hours = int(match.group(1))
        minutes = int(match.group(2))
        seconds = int(match.group(3) or 0)
        if 0 <= hours <= 23 and 0 <= minutes <= 59 and 0 <= seconds <= 59:
            return float(hours * 3600 + minutes * 60 + seconds)
        return None
    try:
        normalized = stripped.replace("Z", "+00:00")
        return datetime.fromisoformat(normalized).timestamp()
    except ValueError:
        return None


@lru_cache(maxsize=4)
def _load_schema_validator(schema_path_str: str) -> Draft202012Validator | None:
    path = Path(schema_path_str)
    if not path.is_file():
        return None
    schema_obj = json.loads(path.read_text(encoding="utf-8"))
    return Draft202012Validator(schema_obj)


@dataclass
class _EntityIndex:
    characters: dict[str, dict[str, Any]] = field(default_factory=dict)
    locations: dict[str, dict[str, Any]] = field(default_factory=dict)
    events: dict[str, dict[str, Any]] = field(default_factory=dict)
    evidence: dict[str, dict[str, Any]] = field(default_factory=dict)
    testimonies: dict[str, dict[str, Any]] = field(default_factory=dict)
    deductions: dict[str, dict[str, Any]] = field(default_factory=dict)
    graph_nodes: dict[str, dict[str, Any]] = field(default_factory=dict)
    victim_id: str | None = None


class CaseValidator:
    """Validates a PARADOX case definition against schema and mystery solvability rules."""

    def __init__(self, shared_schemas_dir: Path | None = None) -> None:
        self._case_schema_path = (
            (shared_schemas_dir / "case.schema.json") if shared_schemas_dir else None
        )

    def validate(
        self,
        case_data: dict[str, Any],
        *,
        strict_graph_checks: bool = True,
    ) -> CaseValidationResult:
        """Run structural, timeline, reachability, and unique-culprit checks."""
        errors: list[ValidationIssue] = []
        warnings: list[ValidationIssue] = []

        self._validate_schema(case_data, errors)
        index = self._build_entity_index(case_data, errors)
        self._validate_referential_integrity(
            case_data, index, errors, warnings, strict_graph_checks
        )
        self._validate_timeline(case_data, index, errors, warnings)
        reachable_evidence = self._validate_evidence_reachability(
            case_data, index, errors, warnings
        )
        self._validate_unique_culprit(case_data, index, errors, warnings)

        suspects = [
            c for c in index.characters.values() if c.get("isSuspect", True) is not False
        ]
        graph = case_data.get("knowledgeGraph")
        graph_nodes = graph.get("nodes", []) if isinstance(graph, dict) else []
        graph_edges = graph.get("edges", []) if isinstance(graph, dict) else []

        metrics = CaseValidationMetrics(
            suspectCount=len(suspects),
            evidenceCount=len(index.evidence),
            reachableEvidenceCount=len(reachable_evidence),
            decisiveDeductionCount=len(index.deductions),
            timelineEventCount=len(index.events),
            graphNodeCount=len(graph_nodes) if isinstance(graph_nodes, list) else 0,
            graphEdgeCount=len(graph_edges) if isinstance(graph_edges, list) else 0,
        )
        return CaseValidationResult(
            valid=len(errors) == 0,
            errors=errors,
            warnings=warnings,
            metrics=metrics,
        )

    def _add_issue(
        self,
        bucket: list[ValidationIssue],
        code: str,
        path: str,
        message: str,
        severity: str,
    ) -> None:
        bucket.append(
            ValidationIssue(
                code=code,
                path=path,
                message=message,
                severity="error" if severity == "error" else "warning",
            )
        )

    def _validate_schema(
        self,
        case_data: dict[str, Any],
        errors: list[ValidationIssue],
    ) -> None:
        if not isinstance(case_data, dict):
            self._add_issue(
                errors, "INVALID_CASE_TYPE", "$", "Case payload must be a JSON object.", "error"
            )
            return

        validator = (
            _load_schema_validator(str(self._case_schema_path))
            if self._case_schema_path is not None
            else None
        )
        if validator is not None:
            for err in sorted(validator.iter_errors(case_data), key=lambda e: list(e.path)):
                path_str = "$." + ".".join(str(p) for p in err.path) if err.path else "$"
                self._add_issue(errors, "SCHEMA_VALIDATION_ERROR", path_str, err.message, "error")
            return

        required_keys = (
            "caseId",
            "culpritId",
            "incident",
            "victim",
            "motive",
            "opportunity",
            "characters",
            "canonicalTimeline",
            "locations",
            "evidence",
            "decisiveDeductions",
            "proofConditions",
            "knowledgeGraph",
        )
        for key in required_keys:
            if key not in case_data:
                self._add_issue(
                    errors,
                    "MISSING_REQUIRED_FIELD",
                    f"$.{key}",
                    f"Missing required case field '{key}'.",
                    "error",
                )

    def _index_collection(
        self,
        items: Any,
        target: dict[str, dict[str, Any]],
        path_prefix: str,
        errors: list[ValidationIssue],
    ) -> None:
        if not isinstance(items, list):
            return
        for idx, item in enumerate(items):
            if not isinstance(item, dict):
                continue
            item_id = item.get("id")
            if not isinstance(item_id, str) or not item_id:
                continue
            if item_id in target:
                self._add_issue(
                    errors,
                    "DUPLICATE_ENTITY_ID",
                    f"{path_prefix}[{idx}].id",
                    f"Duplicate entity id '{item_id}'.",
                    "error",
                )
            else:
                target[item_id] = item

    def _build_entity_index(
        self,
        case_data: dict[str, Any],
        errors: list[ValidationIssue],
    ) -> _EntityIndex:
        index = _EntityIndex()
        victim = case_data.get("victim")
        if isinstance(victim, dict) and isinstance(victim.get("id"), str):
            index.victim_id = victim["id"]

        self._index_collection(
            case_data.get("characters"), index.characters, "$.characters", errors
        )
        self._index_collection(
            case_data.get("locations"), index.locations, "$.locations", errors
        )
        self._index_collection(
            case_data.get("canonicalTimeline"),
            index.events,
            "$.canonicalTimeline",
            errors,
        )
        self._index_collection(
            case_data.get("evidence"), index.evidence, "$.evidence", errors
        )
        self._index_collection(
            case_data.get("testimonies"), index.testimonies, "$.testimonies", errors
        )
        self._index_collection(
            case_data.get("decisiveDeductions"),
            index.deductions,
            "$.decisiveDeductions",
            errors,
        )

        graph = case_data.get("knowledgeGraph")
        if isinstance(graph, dict):
            self._index_collection(
                graph.get("nodes"), index.graph_nodes, "$.knowledgeGraph.nodes", errors
            )

        if index.victim_id and index.victim_id in index.characters:
            self._add_issue(
                errors,
                "VICTIM_IN_CHARACTERS",
                "$.victim.id",
                f"Victim id '{index.victim_id}' must not duplicate a suspect character id.",
                "error",
            )
        return index

    def _validate_referential_integrity(
        self,
        case_data: dict[str, Any],
        index: _EntityIndex,
        errors: list[ValidationIssue],
        warnings: list[ValidationIssue],
        strict_graph_checks: bool,
    ) -> None:
        all_people = set(index.characters.keys())
        if index.victim_id:
            all_people.add(index.victim_id)

        def check_ref(
            ref_id: Any, valid_set: set[str] | dict[str, Any], path: str, label: str
        ) -> None:
            if isinstance(ref_id, str) and ref_id and ref_id not in valid_set:
                self._add_issue(
                    errors,
                    "UNKNOWN_REFERENCE",
                    path,
                    f"Unknown {label} reference '{ref_id}'.",
                    "error",
                )

        incident = case_data.get("incident")
        if isinstance(incident, dict):
            check_ref(
                incident.get("locationId"),
                index.locations,
                "$.incident.locationId",
                "location",
            )

        victim = case_data.get("victim")
        if isinstance(victim, dict):
            check_ref(
                victim.get("lastSeenLocationId"),
                index.locations,
                "$.victim.lastSeenLocationId",
                "location",
            )

        motive = case_data.get("motive")
        if isinstance(motive, dict):
            check_ref(
                motive.get("targetCharacterId"),
                all_people,
                "$.motive.targetCharacterId",
                "person",
            )
            for i, ev_id in enumerate(motive.get("relatedEvidenceIds", []) or []):
                check_ref(ev_id, index.evidence, f"$.motive.relatedEvidenceIds[{i}]", "evidence")

        opportunity = case_data.get("opportunity")
        if isinstance(opportunity, dict):
            check_ref(opportunity.get("eventId"), index.events, "$.opportunity.eventId", "event")
            check_ref(
                opportunity.get("locationId"),
                index.locations,
                "$.opportunity.locationId",
                "location",
            )
            for i, ev_id in enumerate(opportunity.get("corroboratingEvidenceIds", []) or []):
                check_ref(
                    ev_id,
                    index.evidence,
                    f"$.opportunity.corroboratingEvidenceIds[{i}]",
                    "evidence",
                )

        for idx, loc in enumerate(case_data.get("locations", []) or []):
            if not isinstance(loc, dict):
                continue
            for c_idx, conn_id in enumerate(loc.get("connectedLocationIds", []) or []):
                check_ref(
                    conn_id,
                    index.locations,
                    f"$.locations[{idx}].connectedLocationIds[{c_idx}]",
                    "location",
                )
            unlock_cond = loc.get("unlockCondition")
            if isinstance(unlock_cond, dict):
                for e_idx, ev_id in enumerate(unlock_cond.get("requiredEvidenceIds", []) or []):
                    check_ref(
                        ev_id,
                        index.evidence,
                        f"$.locations[{idx}].unlockCondition.requiredEvidenceIds[{e_idx}]",
                        "evidence",
                    )

        for idx, evt in enumerate(case_data.get("canonicalTimeline", []) or []):
            if not isinstance(evt, dict):
                continue
            check_ref(
                evt.get("locationId"),
                index.locations,
                f"$.canonicalTimeline[{idx}].locationId",
                "location",
            )
            for p_idx, person_id in enumerate(evt.get("participantIds", []) or []):
                check_ref(
                    person_id,
                    all_people,
                    f"$.canonicalTimeline[{idx}].participantIds[{p_idx}]",
                    "person",
                )

        for idx, ev in enumerate(case_data.get("evidence", []) or []):
            if not isinstance(ev, dict):
                continue
            check_ref(
                ev.get("locationId"), index.locations, f"$.evidence[{idx}].locationId", "location"
            )
            for e_idx, evt_id in enumerate(ev.get("relatedEventIds", []) or []):
                check_ref(
                    evt_id, index.events, f"$.evidence[{idx}].relatedEventIds[{e_idx}]", "event"
                )
            for c_idx, char_id in enumerate(ev.get("relatedCharacterIds", []) or []):
                check_ref(
                    char_id,
                    all_people,
                    f"$.evidence[{idx}].relatedCharacterIds[{c_idx}]",
                    "person",
                )
            for d_idx, ded_id in enumerate(ev.get("relatedDeductionIds", []) or []):
                check_ref(
                    ded_id,
                    index.deductions,
                    f"$.evidence[{idx}].relatedDeductionIds[{d_idx}]",
                    "deduction",
                )
            disc = ev.get("discoveryCondition")
            if isinstance(disc, dict):
                for r_idx, req_ev in enumerate(disc.get("requiredEvidenceIds", []) or []):
                    check_ref(
                        req_ev,
                        index.evidence,
                        f"$.evidence[{idx}].discoveryCondition.requiredEvidenceIds[{r_idx}]",
                        "evidence",
                    )

        for idx, test in enumerate(case_data.get("testimonies", []) or []):
            if not isinstance(test, dict):
                continue
            check_ref(
                test.get("characterId"),
                index.characters,
                f"$.testimonies[{idx}].characterId",
                "character",
            )
            check_ref(
                test.get("claimedLocationId"),
                index.locations,
                f"$.testimonies[{idx}].claimedLocationId",
                "location",
            )
            for e_idx, evt_id in enumerate(test.get("claimedTimelineEventIds", []) or []):
                check_ref(
                    evt_id,
                    index.events,
                    f"$.testimonies[{idx}].claimedTimelineEventIds[{e_idx}]",
                    "event",
                )
            for ev_idx, ev_id in enumerate(test.get("contradictedByEvidenceIds", []) or []):
                check_ref(
                    ev_id,
                    index.evidence,
                    f"$.testimonies[{idx}].contradictedByEvidenceIds[{ev_idx}]",
                    "evidence",
                )

        for idx, ded in enumerate(case_data.get("decisiveDeductions", []) or []):
            if not isinstance(ded, dict):
                continue
            for e_idx, ev_id in enumerate(ded.get("requiredEvidenceIds", []) or []):
                check_ref(
                    ev_id,
                    index.evidence,
                    f"$.decisiveDeductions[{idx}].requiredEvidenceIds[{e_idx}]",
                    "evidence",
                )
            for t_idx, t_id in enumerate(ded.get("requiredTestimonyIds", []) or []):
                check_ref(
                    t_id,
                    index.testimonies,
                    f"$.decisiveDeductions[{idx}].requiredTestimonyIds[{t_idx}]",
                    "testimony",
                )
            for c_idx, c_id in enumerate(ded.get("disprovesCharacterIds", []) or []):
                check_ref(
                    c_id,
                    index.characters,
                    f"$.decisiveDeductions[{idx}].disprovesCharacterIds[{c_idx}]",
                    "character",
                )
            imp_id = ded.get("implicatesCharacterId")
            if imp_id is not None:
                check_ref(
                    imp_id,
                    index.characters,
                    f"$.decisiveDeductions[{idx}].implicatesCharacterId",
                    "character",
                )

        proof = case_data.get("proofConditions")
        if isinstance(proof, dict):
            for i, ev_id in enumerate(proof.get("requiredEvidenceIds", []) or []):
                check_ref(
                    ev_id, index.evidence, f"$.proofConditions.requiredEvidenceIds[{i}]", "evidence"
                )
            for i, t_id in enumerate(proof.get("requiredContradictoryTestimonyIds", []) or []):
                check_ref(
                    t_id,
                    index.testimonies,
                    f"$.proofConditions.requiredContradictoryTestimonyIds[{i}]",
                    "testimony",
                )
            for i, evt_id in enumerate(proof.get("requiredKeyEventIds", []) or []):
                check_ref(
                    evt_id, index.events, f"$.proofConditions.requiredKeyEventIds[{i}]", "event"
                )

        graph = case_data.get("knowledgeGraph")
        if isinstance(graph, dict):
            motive_id = motive.get("id") if isinstance(motive, dict) else None
            rel_ids = {
                r.get("id")
                for r in (case_data.get("relationships") or [])
                if isinstance(r, dict) and isinstance(r.get("id"), str)
            }
            type_lookup: dict[str, set[str]] = {
                "Character": all_people,
                "Evidence": set(index.evidence.keys()),
                "Location": set(index.locations.keys()),
                "Event": set(index.events.keys()),
                "Motive": {motive_id} if isinstance(motive_id, str) else set(),
                "Testimony": set(index.testimonies.keys()),
                "Relationship": rel_ids,
                "Deduction": set(index.deductions.keys()),
            }
            if strict_graph_checks:
                for n_idx, node in enumerate(graph.get("nodes", []) or []):
                    if not isinstance(node, dict):
                        continue
                    n_type = node.get("type")
                    ref_id = node.get("refId")
                    if (
                        isinstance(n_type, str)
                        and n_type in type_lookup
                        and isinstance(ref_id, str)
                        and ref_id not in type_lookup[n_type]
                    ):
                        self._add_issue(
                            errors,
                            "GRAPH_NODE_REF_MISMATCH",
                            f"$.knowledgeGraph.nodes[{n_idx}].refId",
                            (
                                f"Graph node '{node.get('id')}' ({n_type}) "
                                f"references missing entity '{ref_id}'."
                            ),
                            "error",
                        )
            for e_idx, edge in enumerate(graph.get("edges", []) or []):
                if not isinstance(edge, dict):
                    continue
                check_ref(
                    edge.get("source"),
                    index.graph_nodes,
                    f"$.knowledgeGraph.edges[{e_idx}].source",
                    "graph node",
                )
                check_ref(
                    edge.get("target"),
                    index.graph_nodes,
                    f"$.knowledgeGraph.edges[{e_idx}].target",
                    "graph node",
                )
                if edge.get("source") == edge.get("target"):
                    self._add_issue(
                        warnings,
                        "GRAPH_SELF_LOOP",
                        f"$.knowledgeGraph.edges[{e_idx}]",
                        f"Graph edge '{edge.get('id')}' forms a self-loop.",
                        "warning",
                    )

    def _validate_timeline(
        self,
        case_data: dict[str, Any],
        index: _EntityIndex,
        errors: list[ValidationIssue],
        warnings: list[ValidationIssue],
    ) -> None:
        timeline = case_data.get("canonicalTimeline")
        if not isinstance(timeline, list) or not timeline:
            return

        seen_orders: set[int] = set()
        sortable_events: list[tuple[int, float | None, str, dict[str, Any]]] = []
        for idx, evt in enumerate(timeline):
            if not isinstance(evt, dict):
                continue
            order_idx = evt.get("orderIndex")
            ts_raw = evt.get("timestamp")
            parsed_ts = parse_comparable_time(ts_raw) if isinstance(ts_raw, str) else None
            if parsed_ts is None:
                self._add_issue(
                    errors,
                    "INVALID_TIMESTAMP",
                    f"$.canonicalTimeline[{idx}].timestamp",
                    f"Timeline event '{evt.get('id')}' has unparseable timestamp '{ts_raw}'.",
                    "error",
                )
            if isinstance(order_idx, int):
                if order_idx in seen_orders:
                    self._add_issue(
                        errors,
                        "DUPLICATE_TIMELINE_ORDER",
                        f"$.canonicalTimeline[{idx}].orderIndex",
                        f"Duplicate timeline orderIndex '{order_idx}'.",
                        "error",
                    )
                seen_orders.add(order_idx)
                sortable_events.append((order_idx, parsed_ts, str(evt.get("id", "")), evt))

        sortable_events.sort(key=lambda item: item[0])
        prev_ts: float | None = None
        prev_id = ""
        for _order_idx, ts_val, evt_id, _evt in sortable_events:
            if ts_val is not None and prev_ts is not None and ts_val < prev_ts:
                self._add_issue(
                    errors,
                    "TIMELINE_OUT_OF_ORDER",
                    "$.canonicalTimeline",
                    f"Timeline event '{evt_id}' occurs earlier than preceding event '{prev_id}'.",
                    "error",
                )
            if ts_val is not None:
                prev_ts = ts_val
                prev_id = evt_id

        victim = case_data.get("victim")
        if isinstance(victim, dict):
            tod = victim.get("timeOfDeathWindow")
            if isinstance(tod, dict):
                earliest = parse_comparable_time(str(tod.get("earliest", "")))
                latest = parse_comparable_time(str(tod.get("latest", "")))
                if earliest is not None and latest is not None and earliest > latest:
                    self._add_issue(
                        errors,
                        "INVALID_DEATH_WINDOW",
                        "$.victim.timeOfDeathWindow",
                        "Victim timeOfDeathWindow.earliest must not exceed latest.",
                        "error",
                    )

        incident = case_data.get("incident")
        if isinstance(incident, dict):
            occ = parse_comparable_time(str(incident.get("occurredAt", "")))
            disc = parse_comparable_time(str(incident.get("discoveryTime", "")))
            if occ is not None and disc is not None and disc < occ:
                self._add_issue(
                    errors,
                    "DISCOVERY_BEFORE_INCIDENT",
                    "$.incident.discoveryTime",
                    "Incident discoveryTime cannot precede occurredAt.",
                    "error",
                )

        culprit_id = case_data.get("culpritId")
        opportunity = case_data.get("opportunity")
        if isinstance(opportunity, dict):
            w_start = parse_comparable_time(str(opportunity.get("windowStart", "")))
            w_end = parse_comparable_time(str(opportunity.get("windowEnd", "")))
            if w_start is not None and w_end is not None and w_start > w_end:
                self._add_issue(
                    errors,
                    "INVALID_OPPORTUNITY_WINDOW",
                    "$.opportunity",
                    "Opportunity windowStart must not exceed windowEnd.",
                    "error",
                )
            opp_evt_id = opportunity.get("eventId")
            opp_evt = index.events.get(opp_evt_id) if isinstance(opp_evt_id, str) else None
            if opp_evt is not None:
                evt_ts = parse_comparable_time(str(opp_evt.get("timestamp", "")))
                if (
                    evt_ts is not None
                    and w_start is not None
                    and w_end is not None
                    and not (w_start <= evt_ts <= w_end)
                ):
                    self._add_issue(
                        errors,
                        "OPPORTUNITY_EVENT_OUTSIDE_WINDOW",
                        "$.opportunity.eventId",
                        f"Opportunity event '{opp_evt_id}' falls outside opportunity window.",
                        "error",
                    )
                if opp_evt.get("locationId") != opportunity.get("locationId"):
                    self._add_issue(
                        errors,
                        "OPPORTUNITY_LOCATION_MISMATCH",
                        "$.opportunity.locationId",
                        "Opportunity locationId must match opportunity event locationId.",
                        "error",
                    )
                participants = opp_evt.get("participantIds") or []
                if isinstance(culprit_id, str) and culprit_id not in participants:
                    self._add_issue(
                        errors,
                        "CULPRIT_ABSENT_FROM_OPPORTUNITY",
                        "$.opportunity.eventId",
                        (
                            f"Culprit '{culprit_id}' must participate in "
                            f"opportunity event '{opp_evt_id}'."
                        ),
                        "error",
                    )

        # Verify OCCURRED_BEFORE edges form a DAG and align with canonical orderIndex.
        graph = case_data.get("knowledgeGraph")
        if isinstance(graph, dict):
            adj: dict[str, list[str]] = {}
            for edge in graph.get("edges", []) or []:
                if not isinstance(edge, dict) or edge.get("type") != "OCCURRED_BEFORE":
                    continue
                src = edge.get("source")
                dst = edge.get("target")
                if not isinstance(src, str) or not isinstance(dst, str):
                    continue
                adj.setdefault(src, []).append(dst)

                src_node = index.graph_nodes.get(src)
                dst_node = index.graph_nodes.get(dst)
                if (
                    src_node
                    and dst_node
                    and src_node.get("type") == "Event"
                    and dst_node.get("type") == "Event"
                ):
                    src_evt = index.events.get(str(src_node.get("refId")))
                    dst_evt = index.events.get(str(dst_node.get("refId")))
                    if (
                        src_evt
                        and dst_evt
                        and int(src_evt.get("orderIndex", 0)) >= int(dst_evt.get("orderIndex", 0))
                    ):
                        self._add_issue(
                            errors,
                            "TIMELINE_GRAPH_CONFLICT",
                            "$.knowledgeGraph.edges",
                            (
                                f"OCCURRED_BEFORE edge '{edge.get('id')}' "
                                "contradicts canonical orderIndex."
                            ),
                            "error",
                        )

            # 3-color cycle detection
            state: dict[str, int] = {}
            has_cycle = False

            def dfs(node_id: str) -> None:
                nonlocal has_cycle
                if has_cycle:
                    return
                state[node_id] = 1
                for nxt in adj.get(node_id, []):
                    st = state.get(nxt, 0)
                    if st == 1:
                        has_cycle = True
                        return
                    if st == 0:
                        dfs(nxt)
                state[node_id] = 2

            for node_id in adj:
                if state.get(node_id, 0) == 0:
                    dfs(node_id)
            if has_cycle:
                self._add_issue(
                    errors,
                    "TIMELINE_CYCLE",
                    "$.knowledgeGraph.edges",
                    "OCCURRED_BEFORE edges in knowledgeGraph contain a chronological cycle.",
                    "error",
                )

    def _validate_evidence_reachability(
        self,
        case_data: dict[str, Any],
        index: _EntityIndex,
        errors: list[ValidationIssue],
        warnings: list[ValidationIssue],
    ) -> set[str]:
        unlocked_locations: set[str] = {
            loc_id
            for loc_id, loc in index.locations.items()
            if loc.get("unlockedByDefault") is True
        }
        reachable_evidence: set[str] = set()
        reachable_facts: set[str] = set()

        # Seed facts from "always" disclosure rules without evidence prerequisites.
        char_knowledge = case_data.get("characterKnowledge") or []
        for ck in char_knowledge:
            if not isinstance(ck, dict):
                continue
            for rule in ck.get("disclosureRules", []) or []:
                if not isinstance(rule, dict):
                    continue
                if (
                    rule.get("conditionType") == "always"
                    and not (rule.get("requiredEvidenceIds") or [])
                    and not (rule.get("requiredFactIds") or [])
                    and isinstance(rule.get("factId"), str)
                ):
                    reachable_facts.add(rule["factId"])

        changed = True
        while changed:
            changed = False

            # Unlock locations whose unlockCondition prerequisites are satisfied.
            for loc_id, loc in index.locations.items():
                if loc_id in unlocked_locations:
                    continue
                cond = loc.get("unlockCondition") or {}
                req_ev = set(cond.get("requiredEvidenceIds") or [])
                req_facts = set(cond.get("requiredFactIds") or [])
                if req_ev.issubset(reachable_evidence) and req_facts.issubset(reachable_facts):
                    unlocked_locations.add(loc_id)
                    changed = True

            # Collect evidence inside unlocked locations whose discoveryCondition is satisfied.
            for ev_id, ev in index.evidence.items():
                if ev_id in reachable_evidence:
                    continue
                if ev.get("locationId") not in unlocked_locations:
                    continue
                disc = ev.get("discoveryCondition") or {}
                req_ev = set(disc.get("requiredEvidenceIds") or [])
                req_facts = set(disc.get("requiredFactIds") or [])
                if req_ev.issubset(reachable_evidence) and req_facts.issubset(reachable_facts):
                    reachable_evidence.add(ev_id)
                    changed = True
                    for detail in ev.get("inspectableDetails", []) or []:
                        if isinstance(detail, dict):
                            for f_id in detail.get("revealsFactIds", []) or []:
                                if isinstance(f_id, str) and f_id not in reachable_facts:
                                    reachable_facts.add(f_id)
                                    changed = True

            # Unlock disclosure rule facts whose evidence/fact prerequisites are met.
            for ck in char_knowledge:
                if not isinstance(ck, dict):
                    continue
                for rule in ck.get("disclosureRules", []) or []:
                    if not isinstance(rule, dict):
                        continue
                    f_id = rule.get("factId")
                    if not isinstance(f_id, str) or f_id in reachable_facts:
                        continue
                    req_ev = set(rule.get("requiredEvidenceIds") or [])
                    req_facts = set(rule.get("requiredFactIds") or [])
                    if req_ev.issubset(reachable_evidence) and req_facts.issubset(reachable_facts):
                        reachable_facts.add(f_id)
                        changed = True

        unreachable = sorted(set(index.evidence.keys()) - reachable_evidence)
        for ev_id in unreachable:
            self._add_issue(
                warnings,
                "UNREACHABLE_OPTIONAL_EVIDENCE",
                "$.evidence",
                f"Evidence '{ev_id}' cannot be reached from initial unlocked locations/items.",
                "warning",
            )

        proof = case_data.get("proofConditions")
        if isinstance(proof, dict):
            req_ev_list = proof.get("requiredEvidenceIds") or []
            for idx, ev_id in enumerate(req_ev_list):
                if ev_id in index.evidence and ev_id not in reachable_evidence:
                    self._add_issue(
                        errors,
                        "UNREACHABLE_REQUIRED_EVIDENCE",
                        f"$.proofConditions.requiredEvidenceIds[{idx}]",
                        (
                            f"Required proof evidence '{ev_id}' is unreachable "
                            "(deadlock or locked cycle)."
                        ),
                        "error",
                    )
                ev_obj = index.evidence.get(ev_id)
                if ev_obj and ev_obj.get("isMisleading") is True:
                    self._add_issue(
                        errors,
                        "MISLEADING_REQUIRED_EVIDENCE",
                        f"$.proofConditions.requiredEvidenceIds[{idx}]",
                        f"Required proof evidence '{ev_id}' cannot be marked isMisleading=true.",
                        "error",
                    )

            non_misleading_reachable = [
                ev_id
                for ev_id in reachable_evidence
                if index.evidence[ev_id].get("isMisleading") is not True
            ]
            min_count = proof.get("minimumSupportingEvidenceCount", 1)
            if isinstance(min_count, int) and len(non_misleading_reachable) < min_count:
                self._add_issue(
                    errors,
                    "INSUFFICIENT_REACHABLE_EVIDENCE",
                    "$.proofConditions.minimumSupportingEvidenceCount",
                    (
                        "Fewer non-misleading reachable evidence items "
                        "than minimumSupportingEvidenceCount."
                    ),
                    "error",
                )

        for d_idx, ded in enumerate(case_data.get("decisiveDeductions", []) or []):
            if not isinstance(ded, dict):
                continue
            for e_idx, ev_id in enumerate(ded.get("requiredEvidenceIds", []) or []):
                if ev_id in index.evidence and ev_id not in reachable_evidence:
                    self._add_issue(
                        errors,
                        "UNREACHABLE_DEDUCTION_EVIDENCE",
                        f"$.decisiveDeductions[{d_idx}].requiredEvidenceIds[{e_idx}]",
                        f"Deduction '{ded.get('id')}' requires unreachable evidence '{ev_id}'.",
                        "error",
                    )

        return reachable_evidence

    def _validate_unique_culprit(
        self,
        case_data: dict[str, Any],
        index: _EntityIndex,
        errors: list[ValidationIssue],
        warnings: list[ValidationIssue],
    ) -> None:
        culprit_id = case_data.get("culpritId")
        if not isinstance(culprit_id, str) or culprit_id not in index.characters:
            self._add_issue(
                errors,
                "INVALID_CULPRIT",
                "$.culpritId",
                f"culpritId '{culprit_id}' does not match any character in case.",
                "error",
            )
            return

        culprit_char = index.characters[culprit_id]
        if culprit_char.get("isSuspect") is False:
            self._add_issue(
                errors,
                "CULPRIT_NOT_SUSPECT",
                "$.culpritId",
                f"Culprit '{culprit_id}' cannot have isSuspect=false.",
                "error",
            )

        proof = case_data.get("proofConditions")
        motive = case_data.get("motive")
        opportunity = case_data.get("opportunity")
        if isinstance(proof, dict):
            if proof.get("requiredCulpritId") != culprit_id:
                self._add_issue(
                    errors,
                    "PROOF_CULPRIT_MISMATCH",
                    "$.proofConditions.requiredCulpritId",
                    "proofConditions.requiredCulpritId must exactly match culpritId.",
                    "error",
                )
            if isinstance(motive, dict) and proof.get("requiredMotiveId") != motive.get("id"):
                self._add_issue(
                    errors,
                    "PROOF_MOTIVE_MISMATCH",
                    "$.proofConditions.requiredMotiveId",
                    "proofConditions.requiredMotiveId must match motive.id.",
                    "error",
                )
            if (
                isinstance(opportunity, dict)
                and proof.get("requiredOpportunityEventId") != opportunity.get("eventId")
            ):
                self._add_issue(
                    errors,
                    "PROOF_OPPORTUNITY_MISMATCH",
                    "$.proofConditions.requiredOpportunityEventId",
                    "proofConditions.requiredOpportunityEventId must match opportunity.eventId.",
                    "error",
                )

            for idx, t_id in enumerate(proof.get("requiredContradictoryTestimonyIds", []) or []):
                t_obj = index.testimonies.get(t_id)
                if t_obj and t_obj.get("isTruthful") is True:
                    self._add_issue(
                        errors,
                        "TRUTHFUL_CONTRADICTION_REQUIRED",
                        f"$.proofConditions.requiredContradictoryTestimonyIds[{idx}]",
                        f"Required contradictory testimony '{t_id}' is marked isTruthful=true.",
                        "error",
                    )

        # Ensure decisive deductions implicate only the unique culprit and never disprove them.
        implicated_suspects: set[str] = set()
        disproved_suspects: set[str] = set()
        total_points = 0.0
        for d_idx, ded in enumerate(case_data.get("decisiveDeductions", []) or []):
            if not isinstance(ded, dict):
                continue
            pts = ded.get("points", 0)
            if isinstance(pts, int | float):
                total_points += float(pts)
            imp = ded.get("implicatesCharacterId")
            if isinstance(imp, str) and imp:
                implicated_suspects.add(imp)
                if imp != culprit_id:
                    self._add_issue(
                        errors,
                        "NON_UNIQUE_CULPRIT_IMPLICATION",
                        f"$.decisiveDeductions[{d_idx}].implicatesCharacterId",
                        (
                            f"Decisive deduction '{ded.get('id')}' implicates '{imp}', "
                            f"violating unique culprit '{culprit_id}'."
                        ),
                        "error",
                    )
            disproved = ded.get("disprovesCharacterIds") or []
            for dis_id in disproved:
                if isinstance(dis_id, str):
                    disproved_suspects.add(dis_id)
            if culprit_id in disproved:
                self._add_issue(
                    errors,
                    "CULPRIT_DISPROVED_BY_DEDUCTION",
                    f"$.decisiveDeductions[{d_idx}].disprovesCharacterIds",
                    f"Decisive deduction '{ded.get('id')}' cannot disprove culprit '{culprit_id}'.",
                    "error",
                )

        if culprit_id not in implicated_suspects:
            self._add_issue(
                errors,
                "CULPRIT_NOT_IMPLICATED",
                "$.decisiveDeductions",
                f"At least one decisive deduction must implicate culprit '{culprit_id}'.",
                "error",
            )

        if isinstance(proof, dict):
            min_score = proof.get("minimumDeductionScore", 0)
            if isinstance(min_score, int | float) and total_points < float(min_score):
                self._add_issue(
                    errors,
                    "INSUFFICIENT_DEDUCTION_POINTS",
                    "$.proofConditions.minimumDeductionScore",
                    (
                        f"Total deduction points ({total_points}) is less than "
                        f"minimumDeductionScore ({min_score})."
                    ),
                    "error",
                )

        # Verify culprit does not hold an uncontradicted truthful alibi contradicting the crime.
        opp_loc = opportunity.get("locationId") if isinstance(opportunity, dict) else None
        for t_idx, test in enumerate(case_data.get("testimonies", []) or []):
            if not isinstance(test, dict):
                continue
            if (
                test.get("characterId") == culprit_id
                and test.get("isTruthful") is True
                and not (test.get("contradictionIds") or [])
                and opp_loc
                and test.get("claimedLocationId") != opp_loc
            ):
                self._add_issue(
                    errors,
                    "CULPRIT_HAS_TRUTHFUL_ALIBI",
                    f"$.testimonies[{t_idx}]",
                    (
                        f"Culprit '{culprit_id}' cannot have an uncontradicted "
                        f"truthful alibi away from '{opp_loc}'."
                    ),
                    "error",
                )

        # Warn when innocent suspects are not explicitly disproved in any deduction.
        other_suspects = [
            cid
            for cid, char in index.characters.items()
            if cid != culprit_id and char.get("isSuspect", True) is not False
        ]
        for cid in other_suspects:
            if cid not in disproved_suspects:
                self._add_issue(
                    warnings,
                    "SUSPECT_NOT_EXPLICITLY_DISPROVED",
                    "$.decisiveDeductions",
                    (
                        f"Innocent suspect '{cid}' is not explicitly listed in any "
                        "deduction's disprovesCharacterIds."
                    ),
                    "warning",
                )
