import type {
  BoardEdgeLayout,
  BoardLayout,
  BoardNodeLayout,
  Evidence,
  EvidenceCategory,
  GroundTruth,
  Testimony,
  TimelineEvent,
} from '../game/core/types';

export type BoardEntityType =
  'character' | 'evidence' | 'location' | 'event' | 'motive' | 'note' | 'cluster';

export type BoardRelationType = 'confirmed' | 'contradiction' | 'supporting' | 'hypothesis';

export interface BoardRelationStyle {
  type: BoardRelationType;
  label: string;
  shortLabel: string;
  color: string;
  strokeDasharray?: string;
  strokeWidth: number;
  description: string;
}

export const BOARD_RELATION_STYLES: Record<BoardRelationType, BoardRelationStyle> = {
  confirmed: {
    type: 'confirmed',
    label: 'Confirmed Relationship',
    shortLabel: 'Confirmed',
    color: '#B89B65',
    strokeWidth: 2.5,
    description: 'Verified link backed by corroborated case facts.',
  },
  contradiction: {
    type: 'contradiction',
    label: 'Contradiction',
    shortLabel: 'Contradiction',
    color: '#8F303B',
    strokeWidth: 3,
    description: 'Conflicting statement, timeline mismatch, or refuting clue.',
  },
  supporting: {
    type: 'supporting',
    label: 'Supporting Evidence',
    shortLabel: 'Supporting',
    color: '#527D87',
    strokeWidth: 2.25,
    description: 'Physical or forensic clue reinforcing a claim.',
  },
  hypothesis: {
    type: 'hypothesis',
    label: 'Unverified Hypothesis',
    shortLabel: 'Hypothesis',
    color: '#969BA8',
    strokeDasharray: '6 4',
    strokeWidth: 2,
    description: 'Tentative investigative theory awaiting verification.',
  },
};

export const BOARD_RELATION_ORDER: readonly BoardRelationType[] = [
  'confirmed',
  'contradiction',
  'supporting',
  'hypothesis',
];

export interface DecodedEdgeLabel {
  relationType: BoardRelationType;
  text: string;
}

const EDGE_PREFIX_REGEX = /^\[(confirmed|contradiction|supporting|hypothesis)\]\s*(.*)$/i;

export function encodeBoardEdgeLabel(relationType: BoardRelationType, text = ''): string {
  const cleanText = text.trim();
  return cleanText ? `[${relationType}] ${cleanText}` : `[${relationType}]`;
}

export function decodeBoardEdgeLabel(rawLabel?: string): DecodedEdgeLabel {
  if (!rawLabel) {
    return { relationType: 'hypothesis', text: '' };
  }
  const match = rawLabel.match(EDGE_PREFIX_REGEX);
  if (!match) {
    return { relationType: 'hypothesis', text: rawLabel };
  }
  const relationType = match[1].toLowerCase() as BoardRelationType;
  return {
    relationType,
    text: (match[2] ?? '').trim(),
  };
}

export function encodeBoardNodeType(entityType: BoardEntityType, clusterLabel?: string): string {
  if (entityType === 'cluster' && clusterLabel) {
    return `cluster:${clusterLabel.trim()}`;
  }
  return entityType;
}

export function decodeBoardNodeType(rawType: string): {
  entityType: BoardEntityType;
  clusterLabel?: string;
} {
  if (rawType.startsWith('cluster:')) {
    return {
      entityType: 'cluster',
      clusterLabel: rawType.slice('cluster:'.length) || 'Theory Cluster',
    };
  }
  switch (rawType) {
    case 'character':
    case 'evidence':
    case 'location':
    case 'event':
    case 'motive':
    case 'note':
    case 'cluster':
      return { entityType: rawType };
    default:
      return { entityType: 'note' };
  }
}

export function toBoardLayout(
  nodes: readonly BoardNodeLayout[],
  edges: readonly BoardEdgeLayout[],
): BoardLayout {
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
      nodeType: n.nodeType,
      refId: n.refId,
    })),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      ...(e.label ? { label: e.label } : {}),
    })),
  };
}

export type TimelineStatusTag = 'Confirmed' | 'Claimed' | 'Estimated' | 'Disputed' | 'Unknown';

export const TIMELINE_STATUS_TAGS: readonly TimelineStatusTag[] = [
  'Confirmed',
  'Claimed',
  'Estimated',
  'Disputed',
  'Unknown',
];

export type EvidenceVerificationTag = 'unreviewed' | 'verified' | 'misleading';

export const EVIDENCE_CATEGORY_LABELS: Record<EvidenceCategory, string> = {
  physical: 'Physical',
  document: 'Document',
  digital: 'Digital',
  forensic: 'Forensic',
  biological: 'Biological',
  audio: 'Audio',
  financial: 'Financial',
  personal: 'Personal',
};

/**
 * Parses a "HH:MM" timestamp (or ISO time slice) into minutes since midnight.
 */
export function parseTimeToMinutes(timestamp: string): number | null {
  const match = timestamp.match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

export function formatMinutesAsClock(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const hrs = Math.floor(wrapped / 60);
  const mins = wrapped % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

/**
 * Returns ONLY timeline events that are safe to reveal to the player:
 * public events, plus discoverable events referenced by discovered evidence or
 * disclosed character testimonies. Hidden canonical events are strictly excluded.
 */
export function getVisibleTimelineEvents(
  caseDef: GroundTruth,
  discoveredEvidenceIds: readonly string[],
  discoveredFactIds: readonly string[],
  disclosedFactsByCharacter?: Record<string, string[]>,
): TimelineEvent[] {
  const discoveredEvSet = new Set(discoveredEvidenceIds);
  const discoveredFactSet = new Set(discoveredFactIds);
  const disclosedEventIds = new Set<string>();

  for (const ev of caseDef.evidence) {
    if (discoveredEvSet.has(ev.id)) {
      for (const evtId of ev.relatedEventIds) {
        disclosedEventIds.add(evtId);
      }
    }
  }

  for (const ck of caseDef.characterKnowledge) {
    const charDisclosed = new Set(disclosedFactsByCharacter?.[ck.characterId] ?? []);
    const hasDisclosedFact = ck.knownFactIds.some(
      (f) => discoveredFactSet.has(f) || charDisclosed.has(f),
    );
    if (hasDisclosedFact) {
      for (const rule of ck.disclosureRules) {
        if (
          (discoveredFactSet.has(rule.factId) || charDisclosed.has(rule.factId)) &&
          rule.contradictsTestimonyId
        ) {
          const testimony = caseDef.testimonies.find((t) => t.id === rule.contradictsTestimonyId);
          for (const evtId of testimony?.claimedTimelineEventIds ?? []) {
            disclosedEventIds.add(evtId);
          }
        }
      }
    }
  }

  return caseDef.canonicalTimeline.filter((evt) => {
    if (evt.visibility === 'hidden') return false;
    if (evt.visibility === 'public') return true;
    return disclosedEventIds.has(evt.id);
  });
}

/**
 * Formats a timeline event title without leaking hidden canonical descriptions.
 */
export function getSafeEventLabel(
  caseDef: GroundTruth,
  event: TimelineEvent,
  options?: { allowHiddenWindowTitle?: boolean },
): string {
  const locName =
    caseDef.locations.find((l) => l.id === event.locationId)?.name ?? event.locationId;
  if (event.visibility === 'hidden') {
    if (options?.allowHiddenWindowTitle) {
      return `${event.timestamp} — Critical Window (${locName})`;
    }
    return `${event.timestamp} — Unverified Incident Window`;
  }
  return `${event.timestamp} — ${event.title}`;
}

export interface TimelineGapNotice {
  id: string;
  fromTime: string;
  toTime: string;
  gapMinutes: number;
  overlapsCriticalWindow: boolean;
}

export function computeTimelineGaps(
  events: ReadonlyArray<{ id: string; timestamp: string }>,
  criticalWindow: { earliest: string; latest: string },
): TimelineGapNotice[] {
  const gaps: TimelineGapNotice[] = [];
  const winStart = parseTimeToMinutes(criticalWindow.earliest);
  const winEnd = parseTimeToMinutes(criticalWindow.latest);

  for (let i = 0; i < events.length - 1; i++) {
    const current = events[i];
    const next = events[i + 1];
    const startMins = parseTimeToMinutes(current.timestamp);
    const endMins = parseTimeToMinutes(next.timestamp);
    if (startMins === null || endMins === null) continue;
    const diff = endMins - startMins;
    if (diff >= 20) {
      const overlapsCriticalWindow =
        winStart !== null && winEnd !== null && startMins <= winEnd && endMins >= winStart;
      gaps.push({
        id: `gap-${current.id}-${next.id}`,
        fromTime: current.timestamp,
        toTime: next.timestamp,
        gapMinutes: diff,
        overlapsCriticalWindow,
      });
    }
  }
  return gaps;
}

export interface TestimonyOverlapFinding {
  id: string;
  testimonyAId: string;
  testimonyBId: string;
  characterAName: string;
  characterBName: string;
  overlapWindow: string;
  reason: string;
}

export function findTestimonyOverlaps(
  caseDef: GroundTruth,
  testimonies: readonly Testimony[],
  discoveredEvidenceIds: readonly string[],
): TestimonyOverlapFinding[] {
  const findings: TestimonyOverlapFinding[] = [];
  const discoveredEvSet = new Set(discoveredEvidenceIds);
  const charName = (id: string) => caseDef.characters.find((c) => c.id === id)?.name ?? id;

  for (let i = 0; i < testimonies.length; i++) {
    for (let j = i + 1; j < testimonies.length; j++) {
      const a = testimonies[i];
      const b = testimonies[j];
      const aStart = parseTimeToMinutes(a.claimedTimeWindow.start);
      const aEnd = parseTimeToMinutes(a.claimedTimeWindow.end);
      const bStart = parseTimeToMinutes(b.claimedTimeWindow.start);
      const bEnd = parseTimeToMinutes(b.claimedTimeWindow.end);
      if (aStart === null || aEnd === null || bStart === null || bEnd === null) continue;

      const overlapStart = Math.max(aStart, bStart);
      const overlapEnd = Math.min(aEnd, bEnd);
      if (overlapStart > overlapEnd) continue;

      const aRefuted = a.contradictedByEvidenceIds.some((evId) => discoveredEvSet.has(evId));
      const bRefuted = b.contradictedByEvidenceIds.some((evId) => discoveredEvSet.has(evId));
      const sameLocationConflict =
        a.claimedLocationId === b.claimedLocationId && (aRefuted || bRefuted);

      if (aRefuted || bRefuted || sameLocationConflict) {
        findings.push({
          id: `overlap-${a.id}-${b.id}`,
          testimonyAId: a.id,
          testimonyBId: b.id,
          characterAName: charName(a.characterId),
          characterBName: charName(b.characterId),
          overlapWindow: `${formatMinutesAsClock(overlapStart)}–${formatMinutesAsClock(overlapEnd)}`,
          reason:
            aRefuted || bRefuted
              ? 'Overlapping time claim conflicts with discovered physical/forensic evidence.'
              : 'Both witnesses claim presence in the same location during this interval.',
        });
      }
    }
  }
  return findings;
}

/**
 * Checks whether an evidence item has been explicitly deduced by the player via
 * an unlocked DecisiveDeduction (without leaking raw ground-truth `isMisleading`).
 */
export function getEvidenceDeductionStatus(
  evidence: Evidence,
  caseDef: GroundTruth,
  unlockedDeductionIds: readonly string[],
): 'verified_by_deduction' | 'disproved_by_deduction' | null {
  const unlocked = caseDef.decisiveDeductions.filter((d) => unlockedDeductionIds.includes(d.id));
  if (unlocked.some((d) => d.requiredEvidenceIds.includes(evidence.id))) {
    return 'verified_by_deduction';
  }
  const disprovedSet = new Set(unlocked.flatMap((d) => d.disprovesCharacterIds));
  if (
    evidence.relatedCharacterIds.length > 0 &&
    evidence.relatedCharacterIds.every((charId) => disprovedSet.has(charId))
  ) {
    return 'disproved_by_deduction';
  }
  return null;
}

export function deterministicHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
