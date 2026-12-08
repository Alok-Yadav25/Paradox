import { CaseSchema } from '../core/schemas';
import type { CaseValidationResult, GroundTruth, ValidationIssue } from '../core/types';
import { solveCaseAutomated } from './automatedSolver';

function addIssue(
  list: ValidationIssue[],
  code: string,
  path: string,
  message: string,
  severity: 'error' | 'warning',
): void {
  list.push({ code, path, message, severity });
}

function findDuplicateIds(items: ReadonlyArray<{ id: string }>): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) duplicates.add(item.id);
    seen.add(item.id);
  }
  return Array.from(duplicates);
}

/**
 * Validates structural consistency, referential integrity, timeline ordering,
 * intentional contradictions, evidence reachability, and unique culprit solvability.
 */
export function validateCase(
  caseInput: unknown,
  options: { strictGraphChecks?: boolean } = {},
): CaseValidationResult {
  const strictGraphChecks = options.strictGraphChecks ?? true;
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  const parsed = CaseSchema.safeParse(caseInput);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      addIssue(
        errors,
        'SCHEMA_VALIDATION_ERROR',
        issue.path.join('.') || 'root',
        issue.message,
        'error',
      );
    }
    return {
      valid: false,
      errors,
      warnings,
      metrics: {
        suspectCount: 0,
        evidenceCount: 0,
        reachableEvidenceCount: 0,
        decisiveDeductionCount: 0,
        timelineEventCount: 0,
        graphNodeCount: 0,
        graphEdgeCount: 0,
      },
    };
  }

  const caseDef = parsed.data as GroundTruth;

  const characterIds = new Set(caseDef.characters.map((c) => c.id));
  const locationIds = new Set(caseDef.locations.map((l) => l.id));
  const eventIds = new Set(caseDef.canonicalTimeline.map((e) => e.id));
  const evidenceMap = new Map(caseDef.evidence.map((e) => [e.id, e]));
  const testimonyMap = new Map(caseDef.testimonies.map((t) => [t.id, t]));
  const graphNodeIds = new Set(caseDef.knowledgeGraph.nodes.map((n) => n.id));

  // Duplicate ID checks
  const dupGroups: Array<[string, ReadonlyArray<{ id: string }>]> = [
    ['characters', caseDef.characters],
    ['locations', caseDef.locations],
    ['canonicalTimeline', caseDef.canonicalTimeline],
    ['evidence', caseDef.evidence],
    ['testimonies', caseDef.testimonies],
    ['decisiveDeductions', caseDef.decisiveDeductions],
    ['knowledgeGraph.nodes', caseDef.knowledgeGraph.nodes],
    ['knowledgeGraph.edges', caseDef.knowledgeGraph.edges],
  ];
  for (const [groupName, items] of dupGroups) {
    const dups = findDuplicateIds(items);
    if (dups.length > 0) {
      addIssue(
        errors,
        'DUPLICATE_ENTITY_ID',
        groupName,
        `Duplicate IDs in ${groupName}: ${dups.join(', ')}`,
        'error',
      );
    }
  }

  // Ground truth references
  if (!characterIds.has(caseDef.culpritId)) {
    addIssue(
      errors,
      'INVALID_CULPRIT_REF',
      'culpritId',
      `culpritId "${caseDef.culpritId}" does not match any character.`,
      'error',
    );
  }

  if (!locationIds.has(caseDef.incident.locationId)) {
    addIssue(
      errors,
      'INVALID_LOCATION_REF',
      'incident.locationId',
      `Incident location "${caseDef.incident.locationId}" does not exist.`,
      'error',
    );
  }

  if (!locationIds.has(caseDef.victim.lastSeenLocationId)) {
    addIssue(
      errors,
      'INVALID_LOCATION_REF',
      'victim.lastSeenLocationId',
      `Victim lastSeenLocationId "${caseDef.victim.lastSeenLocationId}" does not exist.`,
      'error',
    );
  }

  if (!eventIds.has(caseDef.opportunity.eventId)) {
    addIssue(
      errors,
      'INVALID_EVENT_REF',
      'opportunity.eventId',
      `Opportunity event "${caseDef.opportunity.eventId}" missing from canonicalTimeline.`,
      'error',
    );
  }

  if (!locationIds.has(caseDef.opportunity.locationId)) {
    addIssue(
      errors,
      'INVALID_LOCATION_REF',
      'opportunity.locationId',
      `Opportunity location "${caseDef.opportunity.locationId}" does not exist.`,
      'error',
    );
  }

  // At least one unlocked starting location
  if (!caseDef.locations.some((loc) => loc.unlockedByDefault)) {
    addIssue(
      errors,
      'NO_DEFAULT_LOCATION',
      'locations',
      'At least one location must have unlockedByDefault=true.',
      'error',
    );
  }

  // Timeline ordering consistency
  const orderIndices = caseDef.canonicalTimeline.map((e) => e.orderIndex);
  const sortedOrder = [...orderIndices].sort((a, b) => a - b);
  const isMonotonic = orderIndices.every((val, idx) => val === sortedOrder[idx]);
  if (!isMonotonic || new Set(orderIndices).size !== orderIndices.length) {
    addIssue(
      errors,
      'TIMELINE_ORDER_INVALID',
      'canonicalTimeline',
      'canonicalTimeline orderIndex values must be strictly increasing and unique.',
      'error',
    );
  }

  // Evidence references & misleading guard
  for (const ev of caseDef.evidence) {
    if (!locationIds.has(ev.locationId)) {
      addIssue(
        errors,
        'INVALID_EVIDENCE_LOCATION',
        `evidence.${ev.id}.locationId`,
        `Evidence "${ev.id}" references missing location "${ev.locationId}".`,
        'error',
      );
    }
    if (ev.isMisleading && !ev.misleadingExplanation) {
      addIssue(
        warnings,
        'MISSING_MISLEADING_EXPLANATION',
        `evidence.${ev.id}.misleadingExplanation`,
        `Misleading evidence "${ev.id}" should explain why it is a red herring.`,
        'warning',
      );
    }
  }

  // ProofConditions checks
  const proof = caseDef.proofConditions;
  if (proof.requiredCulpritId !== caseDef.culpritId) {
    addIssue(
      errors,
      'PROOF_CULPRIT_MISMATCH',
      'proofConditions.requiredCulpritId',
      'proofConditions.requiredCulpritId must match culpritId.',
      'error',
    );
  }
  if (proof.requiredMotiveId !== caseDef.motive.id) {
    addIssue(
      errors,
      'PROOF_MOTIVE_MISMATCH',
      'proofConditions.requiredMotiveId',
      'proofConditions.requiredMotiveId must match motive.id.',
      'error',
    );
  }
  if (proof.requiredOpportunityEventId !== caseDef.opportunity.eventId) {
    addIssue(
      errors,
      'PROOF_OPPORTUNITY_MISMATCH',
      'proofConditions.requiredOpportunityEventId',
      'proofConditions.requiredOpportunityEventId must match opportunity.eventId.',
      'error',
    );
  }

  for (const evId of proof.requiredEvidenceIds) {
    const ev = evidenceMap.get(evId);
    if (!ev) {
      addIssue(
        errors,
        'MISSING_REQUIRED_EVIDENCE',
        'proofConditions.requiredEvidenceIds',
        `Required evidence "${evId}" does not exist.`,
        'error',
      );
    } else if (ev.isMisleading) {
      addIssue(
        errors,
        'MISLEADING_IN_PROOF',
        'proofConditions.requiredEvidenceIds',
        `Misleading evidence "${evId}" cannot be listed in requiredEvidenceIds.`,
        'error',
      );
    }
  }

  for (const tId of proof.requiredContradictoryTestimonyIds) {
    const testimony = testimonyMap.get(tId);
    if (!testimony) {
      addIssue(
        errors,
        'MISSING_CONTRADICTORY_TESTIMONY',
        'proofConditions.requiredContradictoryTestimonyIds',
        `Required testimony "${tId}" does not exist.`,
        'error',
      );
    } else if (testimony.isTruthful) {
      addIssue(
        errors,
        'TRUTHFUL_TESTIMONY_MARKED_CONTRADICTION',
        `testimonies.${tId}`,
        `Testimony "${tId}" is marked required contradictory yet has isTruthful=true.`,
        'error',
      );
    } else if (testimony.contradictedByEvidenceIds.length === 0) {
      addIssue(
        errors,
        'UNSUPPORTED_CONTRADICTION',
        `testimonies.${tId}`,
        `False testimony "${tId}" has no contradictedByEvidenceIds.`,
        'error',
      );
    }
  }

  for (const evtId of proof.requiredKeyEventIds) {
    if (!eventIds.has(evtId)) {
      addIssue(
        errors,
        'MISSING_KEY_EVENT',
        'proofConditions.requiredKeyEventIds',
        `Required key event "${evtId}" missing from canonicalTimeline.`,
        'error',
      );
    }
  }

  // KnowledgeGraph checks
  for (const edge of caseDef.knowledgeGraph.edges) {
    if (!graphNodeIds.has(edge.source) || !graphNodeIds.has(edge.target)) {
      addIssue(
        strictGraphChecks ? errors : warnings,
        'DANGLING_GRAPH_EDGE',
        `knowledgeGraph.edges.${edge.id}`,
        `Graph edge "${edge.id}" connects unknown node (${edge.source} -> ${edge.target}).`,
        strictGraphChecks ? 'error' : 'warning',
      );
    }
  }

  // Automated logical solver verification
  const solverResult = solveCaseAutomated(caseDef);
  if (!solverResult.solvable) {
    for (const reason of solverResult.blockingReasons) {
      addIssue(errors, 'CASE_UNSOLVABLE', 'solver', reason, 'error');
    }
  }

  const unreachableEvidence = caseDef.evidence
    .filter((ev) => !solverResult.reachedEvidenceIds.includes(ev.id))
    .map((ev) => ev.id);
  if (unreachableEvidence.length > 0) {
    addIssue(
      warnings,
      'UNREACHABLE_OPTIONAL_EVIDENCE',
      'evidence',
      `Some evidence items were not reached by automated solver: ${unreachableEvidence.join(', ')}`,
      'warning',
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    metrics: {
      suspectCount: caseDef.characters.length,
      evidenceCount: caseDef.evidence.length,
      reachableEvidenceCount: solverResult.reachedEvidenceIds.length,
      decisiveDeductionCount: caseDef.decisiveDeductions.length,
      timelineEventCount: caseDef.canonicalTimeline.length,
      graphNodeCount: caseDef.knowledgeGraph.nodes.length,
      graphEdgeCount: caseDef.knowledgeGraph.edges.length,
    },
  };
}
