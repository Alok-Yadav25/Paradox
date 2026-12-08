import type { GroundTruth } from '../core/types';

export interface SolverTraceStep {
  step: number;
  action:
    | 'discover_evidence'
    | 'inspect_evidence'
    | 'forensic_puzzle'
    | 'unlock_location'
    | 'interrogate'
    | 'deduce';
  targetId: string;
  revealedFactIds: string[];
  reason: string;
}

export interface SolverResult {
  solvable: boolean;
  uniqueCulpritId: string | null;
  candidateCulpritIds: string[];
  reachedEvidenceIds: string[];
  reachedFactIds: string[];
  unlockedLocationIds: string[];
  unlockedDeductionIds: string[];
  satisfiedProofConditions: boolean;
  trace: SolverTraceStep[];
  blockingReasons: string[];
}

const MAX_SOLVER_ITERATIONS = 64;

/**
 * Pure logical forward-chaining solver.
 * Simulates an investigator starting strictly from default unlocked locations
 * and public testimonies, verifying that every required clue, testimony contradiction,
 * and decisive deduction can be discovered without guessing or circular locks.
 */
export function solveCaseAutomated(caseDef: GroundTruth): SolverResult {
  const unlockedLocations = new Set<string>(
    caseDef.locations.filter((loc) => loc.unlockedByDefault).map((loc) => loc.id),
  );
  const reachedEvidence = new Set<string>();
  const inspectedEvidence = new Set<string>();
  const solvedForensics = new Set<string>();
  const reachedFacts = new Set<string>();
  const unlockedDeductions = new Set<string>();
  const trace: SolverTraceStep[] = [];
  let stepCounter = 1;

  const pushTrace = (
    action: SolverTraceStep['action'],
    targetId: string,
    revealedFactIds: string[],
    reason: string,
  ) => {
    trace.push({
      step: stepCounter,
      action,
      targetId,
      revealedFactIds,
      reason,
    });
    stepCounter += 1;
  };

  for (let iter = 0; iter < MAX_SOLVER_ITERATIONS; iter += 1) {
    let progressed = false;

    // 1. Unlock reachable locations
    for (const loc of caseDef.locations) {
      if (unlockedLocations.has(loc.id)) continue;
      const reqEv = loc.unlockCondition?.requiredEvidenceIds ?? [];
      const reqFacts = loc.unlockCondition?.requiredFactIds ?? [];
      if (
        reqEv.every((id) => reachedEvidence.has(id)) &&
        reqFacts.every((id) => reachedFacts.has(id))
      ) {
        unlockedLocations.add(loc.id);
        progressed = true;
        pushTrace('unlock_location', loc.id, [], `Unlocked location ${loc.name}`);
      }
    }

    // 2. Discover reachable evidence in unlocked locations
    for (const ev of caseDef.evidence) {
      if (reachedEvidence.has(ev.id)) continue;
      if (!unlockedLocations.has(ev.locationId)) continue;
      const cond = ev.discoveryCondition;
      const reqEv = cond.requiredEvidenceIds ?? [];
      const reqFacts = cond.requiredFactIds ?? [];
      const reqMet =
        reqEv.every((id) => reachedEvidence.has(id)) &&
        reqFacts.every((id) => reachedFacts.has(id));

      if (reqMet) {
        reachedEvidence.add(ev.id);
        progressed = true;
        pushTrace('discover_evidence', ev.id, [], `Discovered ${ev.name} in ${ev.locationId}`);
      }
    }

    // 3. Inspect reached evidence & solve available forensic puzzles
    for (const ev of caseDef.evidence) {
      if (!reachedEvidence.has(ev.id)) continue;

      if (!inspectedEvidence.has(ev.id)) {
        inspectedEvidence.add(ev.id);
        const newFacts: string[] = [];
        for (const detail of ev.inspectableDetails) {
          for (const factId of detail.revealsFactIds) {
            if (!reachedFacts.has(factId)) {
              reachedFacts.add(factId);
              newFacts.push(factId);
            }
          }
        }
        progressed = true;
        pushTrace('inspect_evidence', ev.id, newFacts, `Inspected ${ev.name}`);
      }

      if (ev.forensicPuzzleType !== 'none' && !solvedForensics.has(ev.id)) {
        solvedForensics.add(ev.id);
        progressed = true;
        pushTrace(
          'forensic_puzzle',
          ev.id,
          [],
          `Completed ${ev.forensicPuzzleType} analysis on ${ev.name}`,
        );
      }
    }

    // 4. Interrogate characters via reachable disclosure rules
    for (const knowledge of caseDef.characterKnowledge) {
      const char = caseDef.characters.find((c) => c.id === knowledge.characterId);
      if (!char) continue;
      const maxReachableTrust = Math.min(100, char.initialTrust + 40);
      const maxReachableStress = Math.min(100, char.stress + 45);

      for (const rule of knowledge.disclosureRules) {
        if (reachedFacts.has(rule.factId)) continue;

        const reqEv = rule.requiredEvidenceIds ?? [];
        const reqFacts = rule.requiredFactIds ?? [];
        const evMet = reqEv.every((id) => reachedEvidence.has(id));
        const factsMet = reqFacts.every((id) => reachedFacts.has(id));
        if (!evMet || !factsMet) continue;

        let conditionMet = false;
        switch (rule.conditionType) {
          case 'always':
            conditionMet = true;
            break;
          case 'trust_threshold':
            conditionMet = maxReachableTrust >= (rule.minTrust ?? 0);
            break;
          case 'stress_threshold':
            conditionMet = maxReachableStress >= (rule.minStress ?? 0);
            break;
          case 'evidence_presented':
            conditionMet = reqEv.length > 0 && evMet;
            break;
          case 'contradiction_exposed': {
            const targetTestimony = caseDef.testimonies.find(
              (t) => t.id === rule.contradictsTestimonyId,
            );
            conditionMet = Boolean(
              targetTestimony &&
              targetTestimony.contradictedByEvidenceIds.some((evId) => reachedEvidence.has(evId)),
            );
            break;
          }
        }

        if (conditionMet) {
          reachedFacts.add(rule.factId);
          progressed = true;
          pushTrace(
            'interrogate',
            char.id,
            [rule.factId],
            `${char.name} disclosed ${rule.factId} (${rule.conditionType})`,
          );
        }
      }
    }

    // 5. Evaluate decisive deductions
    for (const deduction of caseDef.decisiveDeductions) {
      if (unlockedDeductions.has(deduction.id)) continue;
      const evMet = deduction.requiredEvidenceIds.every((id) => reachedEvidence.has(id));
      const factsMet = deduction.requiredFactIds.every((id) => reachedFacts.has(id));
      if (evMet && factsMet) {
        unlockedDeductions.add(deduction.id);
        progressed = true;
        pushTrace('deduce', deduction.id, [], `Unlocked deduction: ${deduction.title}`);
      }
    }

    if (!progressed) break;
  }

  // Evaluate proof reachability
  const blockingReasons: string[] = [];
  const proof = caseDef.proofConditions;

  const missingRequiredEvidence = proof.requiredEvidenceIds.filter(
    (id) => !reachedEvidence.has(id),
  );
  if (missingRequiredEvidence.length > 0) {
    blockingReasons.push(`Unreachable mandatory evidence: ${missingRequiredEvidence.join(', ')}`);
  }

  const contradictedTestimonies = new Set<string>();
  for (const testimony of caseDef.testimonies) {
    if (
      !testimony.isTruthful &&
      testimony.contradictedByEvidenceIds.some((evId) => reachedEvidence.has(evId))
    ) {
      contradictedTestimonies.add(testimony.id);
    }
  }

  const missingContradictions = proof.requiredContradictoryTestimonyIds.filter(
    (id) => !contradictedTestimonies.has(id),
  );
  if (missingContradictions.length > 0) {
    blockingReasons.push(
      `Unprovable contradictory testimonies: ${missingContradictions.join(', ')}`,
    );
  }

  // Deduce culprit candidates strictly from reached evidence, contradicted testimonies & deductions
  const disprovenCharacterIds = new Set<string>();
  const implicatedCharacterIds = new Set<string>();

  for (const deduction of caseDef.decisiveDeductions) {
    if (!unlockedDeductions.has(deduction.id)) continue;
    for (const id of deduction.disprovesCharacterIds) {
      disprovenCharacterIds.add(id);
    }
    if (deduction.implicatesCharacterId) {
      implicatedCharacterIds.add(deduction.implicatesCharacterId);
    }
  }

  const candidateCulpritIds = caseDef.characters
    .filter((char) => {
      if (disprovenCharacterIds.has(char.id)) return false;

      const linkedNonMisleadingEvidence = caseDef.evidence.some(
        (ev) =>
          reachedEvidence.has(ev.id) &&
          !ev.isMisleading &&
          ev.relatedCharacterIds.includes(char.id) &&
          (ev.relatedEventIds.includes(proof.requiredOpportunityEventId) ||
            caseDef.motive.relatedEvidenceIds.includes(ev.id)),
      );
      if (!linkedNonMisleadingEvidence) return false;

      const hasExposedLie = caseDef.testimonies.some(
        (t) => t.characterId === char.id && contradictedTestimonies.has(t.id),
      );
      const isImplicated = implicatedCharacterIds.has(char.id);

      if (implicatedCharacterIds.size > 0 && !isImplicated) {
        return false;
      }

      return hasExposedLie || isImplicated;
    })
    .map((c) => c.id);

  if (candidateCulpritIds.length === 0) {
    blockingReasons.push('No suspect can be uniquely proven as culprit from reachable evidence.');
  } else if (candidateCulpritIds.length > 1) {
    blockingReasons.push(`Ambiguous culprit candidates remain: ${candidateCulpritIds.join(', ')}`);
  } else if (candidateCulpritIds[0] !== caseDef.culpritId) {
    blockingReasons.push(
      `Solver converged on ${candidateCulpritIds[0]}, mismatching ground truth culprit ${caseDef.culpritId}.`,
    );
  }

  const satisfiedProofConditions =
    missingRequiredEvidence.length === 0 &&
    missingContradictions.length === 0 &&
    candidateCulpritIds.length === 1 &&
    candidateCulpritIds[0] === caseDef.culpritId;

  return {
    solvable: satisfiedProofConditions && blockingReasons.length === 0,
    uniqueCulpritId: candidateCulpritIds.length === 1 ? candidateCulpritIds[0]! : null,
    candidateCulpritIds,
    reachedEvidenceIds: Array.from(reachedEvidence),
    reachedFactIds: Array.from(reachedFacts),
    unlockedLocationIds: Array.from(unlockedLocations),
    unlockedDeductionIds: Array.from(unlockedDeductions),
    satisfiedProofConditions,
    trace,
    blockingReasons,
  };
}
