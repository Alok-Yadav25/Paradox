import { KnowledgeGraph } from '../core/graph';
import type { Evidence, GroundTruth, Testimony } from '../core/types';

export type HintTier = 1 | 2 | 3 | 4 | 5;

export interface ProgressiveHint {
  tier: HintTier;
  tierLabel: string;
  message: string;
  targetType?: 'location' | 'character' | 'evidence' | 'deduction' | 'accusation';
  targetId?: string;
  relatedIds: string[];
}

export interface InvestigationProgressSnapshot {
  currentLocationId: string;
  discoveredEvidenceIds: string[];
  inspectedEvidenceIds: string[];
  solvedForensicIds: string[];
  discoveredFactIds: string[];
  unlockedLocationIds: string[];
  unlockedDeductionIds: string[];
  characterStates: Record<
    string,
    {
      trust: number;
      stress: number;
      disclosedFactIds: string[];
      interviewCount: number;
    }
  >;
}

const TIER_LABELS: Record<HintTier, string> = {
  1: 'General Direction',
  2: 'Character / Location Focus',
  3: 'Evidence Category',
  4: 'Missing Connection',
  5: 'Deduction Assistance',
};

export function isEvidenceDiscoverable(
  evidence: Evidence,
  progress: Pick<
    InvestigationProgressSnapshot,
    'discoveredEvidenceIds' | 'discoveredFactIds' | 'unlockedLocationIds'
  >,
): boolean {
  if (progress.discoveredEvidenceIds.includes(evidence.id)) return false;
  if (!progress.unlockedLocationIds.includes(evidence.locationId)) return false;

  const reqEv = evidence.discoveryCondition.requiredEvidenceIds ?? [];
  const reqFacts = evidence.discoveryCondition.requiredFactIds ?? [];
  return (
    reqEv.every((id) => progress.discoveredEvidenceIds.includes(id)) &&
    reqFacts.every((id) => progress.discoveredFactIds.includes(id))
  );
}

export function getDiscoverableEvidenceForLocation(
  caseDef: GroundTruth,
  locationId: string,
  progress: Pick<
    InvestigationProgressSnapshot,
    'discoveredEvidenceIds' | 'discoveredFactIds' | 'unlockedLocationIds'
  >,
): Evidence[] {
  return caseDef.evidence.filter(
    (ev) => ev.locationId === locationId && isEvidenceDiscoverable(ev, progress),
  );
}

export function getAvailableForensicPuzzles(
  caseDef: GroundTruth,
  progress: Pick<InvestigationProgressSnapshot, 'discoveredEvidenceIds' | 'solvedForensicIds'>,
): Evidence[] {
  return caseDef.evidence.filter(
    (ev) =>
      ev.forensicPuzzleType !== 'none' &&
      progress.discoveredEvidenceIds.includes(ev.id) &&
      !progress.solvedForensicIds.includes(ev.id),
  );
}

export function getUninspectedEvidence(
  caseDef: GroundTruth,
  progress: Pick<InvestigationProgressSnapshot, 'discoveredEvidenceIds' | 'inspectedEvidenceIds'>,
): Evidence[] {
  return caseDef.evidence.filter(
    (ev) =>
      progress.discoveredEvidenceIds.includes(ev.id) &&
      !progress.inspectedEvidenceIds.includes(ev.id),
  );
}

export function getContradictoryTestimoniesForEvidence(
  caseDef: GroundTruth,
  evidenceId: string,
): Testimony[] {
  return caseDef.testimonies.filter((t) => t.contradictedByEvidenceIds.includes(evidenceId));
}

/**
 * Computes a 5-tier progressive hint strictly from KnowledgeGraph structure
 * and current player progress, never leaking hidden culprit identity or unearned secrets.
 */
export function computeProgressiveHint(
  caseDef: GroundTruth,
  progress: InvestigationProgressSnapshot,
  tier: HintTier,
): ProgressiveHint {
  const discoveredEvSet = new Set(progress.discoveredEvidenceIds);
  const discoveredFactSet = new Set(progress.discoveredFactIds);
  const unlockedDeductionSet = new Set(progress.unlockedDeductionIds);

  const discoverableEvidence = caseDef.evidence.filter((ev) =>
    isEvidenceDiscoverable(ev, progress),
  );
  const uninspectedEvidence = getUninspectedEvidence(caseDef, progress);
  const openForensics = getAvailableForensicPuzzles(caseDef, progress);

  const nextUnlockableLocation = caseDef.locations.find((loc) => {
    if (progress.unlockedLocationIds.includes(loc.id)) return false;
    const reqEv = loc.unlockCondition?.requiredEvidenceIds ?? [];
    const reqFacts = loc.unlockCondition?.requiredFactIds ?? [];
    return (
      reqEv.every((id) => discoveredEvSet.has(id)) &&
      reqFacts.every((id) => discoveredFactSet.has(id))
    );
  });

  const interviewCandidate = caseDef.characterKnowledge.find((ck) => {
    const state = progress.characterStates[ck.characterId];
    return ck.disclosureRules.some((rule) => {
      if (discoveredFactSet.has(rule.factId)) return false;
      const reqEv = rule.requiredEvidenceIds ?? [];
      return reqEv.every((id) => discoveredEvSet.has(id)) && (!state || state.interviewCount < 3);
    });
  });

  const graph = new KnowledgeGraph(caseDef.knowledgeGraph);
  const nextDeduction = caseDef.decisiveDeductions.find((d) => !unlockedDeductionSet.has(d.id));

  if (tier === 1) {
    if (discoverableEvidence.length > 0) {
      return {
        tier,
        tierLabel: TIER_LABELS[tier],
        message:
          'Physical traces remain uncollected inside your currently accessible locations. Re-examine scene hotspots carefully.',
        targetType: 'location',
        targetId: discoverableEvidence[0]!.locationId,
        relatedIds: discoverableEvidence.map((e) => e.locationId),
      };
    }
    if (uninspectedEvidence.length > 0 || openForensics.length > 0) {
      return {
        tier,
        tierLabel: TIER_LABELS[tier],
        message:
          'You already hold key items whose hidden details have not been examined in the 3D Inspector or Forensic Lab.',
        targetType: 'evidence',
        targetId: (uninspectedEvidence[0] ?? openForensics[0])!.id,
        relatedIds: [...uninspectedEvidence, ...openForensics].map((e) => e.id),
      };
    }
    if (interviewCandidate) {
      return {
        tier,
        tierLabel: TIER_LABELS[tier],
        message:
          'A witness or suspect has unspoken knowledge relevant to the evidence you now carry. Return to the Interrogation Room.',
        targetType: 'character',
        targetId: interviewCandidate.characterId,
        relatedIds: [interviewCandidate.characterId],
      };
    }
    return {
      tier,
      tierLabel: TIER_LABELS[tier],
      message:
        'Cross-reference your confirmed facts and testimonies on the Evidence Board to prepare your final accusation.',
      targetType: 'accusation',
      relatedIds: [],
    };
  }

  if (tier === 2) {
    if (nextUnlockableLocation) {
      return {
        tier,
        tierLabel: TIER_LABELS[tier],
        message: `Access to "${nextUnlockableLocation.name}" is now available based on items you hold.`,
        targetType: 'location',
        targetId: nextUnlockableLocation.id,
        relatedIds: [nextUnlockableLocation.id],
      };
    }
    if (discoverableEvidence.length > 0) {
      const loc = caseDef.locations.find((l) => l.id === discoverableEvidence[0]!.locationId);
      return {
        tier,
        tierLabel: TIER_LABELS[tier],
        message: `Inspect "${loc?.name ?? discoverableEvidence[0]!.locationId}" — at least one item awaits collection there.`,
        targetType: 'location',
        targetId: loc?.id,
        relatedIds: loc ? [loc.id] : [],
      };
    }
    if (interviewCandidate) {
      const char = caseDef.characters.find((c) => c.id === interviewCandidate.characterId);
      return {
        tier,
        tierLabel: TIER_LABELS[tier],
        message: `Question ${char?.name ?? interviewCandidate.characterId} further about recent discoveries.`,
        targetType: 'character',
        targetId: interviewCandidate.characterId,
        relatedIds: [interviewCandidate.characterId],
      };
    }
    if (openForensics.length > 0) {
      return {
        tier,
        tierLabel: TIER_LABELS[tier],
        message: `Run forensic diagnostics on "${openForensics[0]!.name}" in the Forensic Lab.`,
        targetType: 'evidence',
        targetId: openForensics[0]!.id,
        relatedIds: [openForensics[0]!.id],
      };
    }
  }

  if (tier === 3) {
    const targetEv = discoverableEvidence[0] ?? openForensics[0] ?? uninspectedEvidence[0];
    if (targetEv) {
      const puzzleHint =
        targetEv.forensicPuzzleType !== 'none'
          ? ` using ${targetEv.forensicPuzzleType.replace('_', ' ')} analysis`
          : '';
      return {
        tier,
        tierLabel: TIER_LABELS[tier],
        message: `Focus on ${targetEv.category} evidence (${targetEv.provenance})${puzzleHint}.`,
        targetType: 'evidence',
        targetId: targetEv.id,
        relatedIds: [targetEv.id, targetEv.locationId],
      };
    }
    if (interviewCandidate) {
      const nextRule = interviewCandidate.disclosureRules.find(
        (r) => !discoveredFactSet.has(r.factId),
      );
      return {
        tier,
        tierLabel: TIER_LABELS[tier],
        message:
          nextRule?.hintText ??
          'Present recently analyzed physical or financial evidence during interrogation.',
        targetType: 'character',
        targetId: interviewCandidate.characterId,
        relatedIds: [interviewCandidate.characterId],
      };
    }
  }

  if (tier === 4) {
    // Look up a KnowledgeGraph connection starting from already discovered evidence
    for (const evId of progress.discoveredEvidenceIds) {
      const evNode = graph.getNodeByRef(evId);
      if (!evNode) continue;
      const edges = graph
        .getEdgesFrom(evNode.id, ['CONTRADICTS', 'SUPPORTS', 'CONFIRMS'])
        .filter((edge) => !edge.isHidden);
      if (edges.length > 0) {
        const targetNode = graph.getNode(edges[0]!.target);
        if (targetNode) {
          return {
            tier,
            tierLabel: TIER_LABELS[tier],
            message: `Graph trace: "${evNode.label}" ${edges[0]!.type.toLowerCase().replace('_', ' ')} "${targetNode.label}". Link these on your Evidence Board.`,
            targetType: 'deduction',
            targetId: targetNode.refId,
            relatedIds: [evId, targetNode.refId],
          };
        }
      }
    }

    if (nextDeduction) {
      const knownRefs = [
        ...nextDeduction.requiredEvidenceIds.filter((id) => discoveredEvSet.has(id)),
      ];
      return {
        tier,
        tierLabel: TIER_LABELS[tier],
        message: `Compare statements involving ${knownRefs.length > 0 ? knownRefs.join(' and ') : 'timeline timestamps'} to uncover an alibi contradiction.`,
        targetType: 'deduction',
        targetId: nextDeduction.id,
        relatedIds: knownRefs,
      };
    }
  }

  // Tier 5: Strong deduction assistance (without spoiling final culprit answer directly)
  if (nextDeduction) {
    const missingEv = nextDeduction.requiredEvidenceIds
      .filter((id) => !discoveredEvSet.has(id))
      .map((id) => caseDef.evidence.find((e) => e.id === id)?.name ?? id);
    const missingLocations = nextDeduction.requiredEvidenceIds
      .filter((id) => !discoveredEvSet.has(id))
      .map((id) => {
        const ev = caseDef.evidence.find((e) => e.id === id);
        return caseDef.locations.find((l) => l.id === ev?.locationId)?.name ?? '';
      })
      .filter(Boolean);

    if (missingEv.length > 0) {
      return {
        tier: 5,
        tierLabel: TIER_LABELS[5],
        message: `To unlock deduction "${nextDeduction.title}", locate and inspect ${missingEv.join(', ')}${missingLocations.length > 0 ? ` (check ${Array.from(new Set(missingLocations)).join(', ')})` : ''}.`,
        targetType: 'deduction',
        targetId: nextDeduction.id,
        relatedIds: nextDeduction.requiredEvidenceIds,
      };
    }

    return {
      tier: 5,
      tierLabel: TIER_LABELS[5],
      message: `All physical clues for "${nextDeduction.title}" are in your possession — inspect every detail and question witnesses whose testimonies overlap ${nextDeduction.requiredTestimonyIds.join(', ')}.`,
      targetType: 'deduction',
      targetId: nextDeduction.id,
      relatedIds: nextDeduction.requiredTestimonyIds,
    };
  }

  return {
    tier: 5,
    tierLabel: TIER_LABELS[5],
    message:
      'Your decisive deductions are assembled. Open the Accusation Workbench and align Culprit, Motive, Opportunity, Supporting Evidence, and Contradicted Testimony.',
    targetType: 'accusation',
    relatedIds: progress.unlockedDeductionIds,
  };
}
