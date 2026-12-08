import type {
  AccusationSubmission,
  DecisiveDeduction,
  EvaluationResult,
  GroundTruth,
} from '../core/types';

export interface AlibiConflict {
  testimonyId: string;
  characterId: string;
  eventId: string;
  conflictingEvidenceIds: string[];
  summary: string;
}

export interface MissingTimePeriod {
  afterTimestamp: string;
  beforeTimestamp: string;
  gapMinutes: number;
  description: string;
}

export interface TimelineValidationResult {
  isOrdered: boolean;
  accuracyScore: number;
  misplacedEventIds: string[];
  missingTimePeriods: MissingTimePeriod[];
  alibiConflicts: AlibiConflict[];
}

export interface DeductionCheckResult {
  unlockedIds: string[];
  newlyUnlocked: DecisiveDeduction[];
  completionPercent: number;
  totalPointsEarned: number;
  totalPointsPossible: number;
}

export interface ReconstructionBeat {
  step: number;
  timestamp: string;
  title: string;
  narrative: string;
  locationName: string;
  involvedCharacterNames: string[];
  tone: 'tension' | 'revelation' | 'climax' | 'epilogue';
}

export interface CaseReconstruction {
  endingType: 'triumph' | 'flawed_conviction' | 'cold_trail';
  headline: string;
  epilogueText: string;
  beats: ReconstructionBeat[];
  shareableSummary: string;
}

function parseClockMinutes(timestamp: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timestamp.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function findAlibiConflicts(
  caseDef: GroundTruth,
  discoveredEvidenceIds: string[],
): AlibiConflict[] {
  const discoveredSet = new Set(discoveredEvidenceIds);
  const conflicts: AlibiConflict[] = [];

  for (const testimony of caseDef.testimonies) {
    const overlappingEvidence = testimony.contradictedByEvidenceIds.filter((id) =>
      discoveredSet.has(id),
    );
    if (overlappingEvidence.length > 0) {
      const charName =
        caseDef.characters.find((c) => c.id === testimony.characterId)?.name ??
        testimony.characterId;
      conflicts.push({
        testimonyId: testimony.id,
        characterId: testimony.characterId,
        eventId: testimony.claimedTimelineEventIds[0] ?? '',
        conflictingEvidenceIds: overlappingEvidence,
        summary: `${charName}'s statement ("${testimony.claimedTimeWindow.start}–${testimony.claimedTimeWindow.end}") conflicts with ${overlappingEvidence.length} piece(s) of physical evidence.`,
      });
    }
  }

  return conflicts;
}

export function findMissingTimePeriods(
  caseDef: GroundTruth,
  visibleEventIds: string[],
): MissingTimePeriod[] {
  const visibleSet = new Set(visibleEventIds);
  const visibleEvents = caseDef.canonicalTimeline
    .filter((evt) => visibleSet.has(evt.id))
    .map((evt) => ({ evt, mins: parseClockMinutes(evt.timestamp) }))
    .filter(
      (item): item is { evt: GroundTruth['canonicalTimeline'][number]; mins: number } =>
        item.mins !== null,
    )
    .sort((a, b) => a.mins - b.mins);

  const gaps: MissingTimePeriod[] = [];
  for (let i = 0; i < visibleEvents.length - 1; i += 1) {
    const current = visibleEvents[i]!;
    const next = visibleEvents[i + 1]!;
    const gap = next.mins - current.mins;
    if (gap >= 20) {
      gaps.push({
        afterTimestamp: current.evt.timestamp,
        beforeTimestamp: next.evt.timestamp,
        gapMinutes: gap,
        description: `${gap}-minute unaccounted interval between "${current.evt.title}" (${current.evt.timestamp}) and "${next.evt.title}" (${next.evt.timestamp}).`,
      });
    }
  }
  return gaps;
}

export function evaluateTimelineOrder(
  caseDef: GroundTruth,
  playerOrderedEventIds: string[],
  discoveredEvidenceIds: string[],
): TimelineValidationResult {
  const canonicalOrderMap = new Map(
    caseDef.canonicalTimeline.map((evt) => [evt.id, evt.orderIndex]),
  );

  const validSubmitted = playerOrderedEventIds.filter((id) => canonicalOrderMap.has(id));
  const misplacedEventIds: string[] = [];

  for (let i = 0; i < validSubmitted.length; i += 1) {
    const currentIdx = canonicalOrderMap.get(validSubmitted[i]!)!;
    const prevIdx = i > 0 ? canonicalOrderMap.get(validSubmitted[i - 1]!)! : -1;
    if (currentIdx <= prevIdx) {
      misplacedEventIds.push(validSubmitted[i]!);
    }
  }

  const total = Math.max(1, validSubmitted.length);
  const accuracyScore = Math.round(((total - misplacedEventIds.length) / total) * 100);

  return {
    isOrdered: misplacedEventIds.length === 0 && validSubmitted.length > 0,
    accuracyScore,
    misplacedEventIds,
    missingTimePeriods: findMissingTimePeriods(caseDef, validSubmitted),
    alibiConflicts: findAlibiConflicts(caseDef, discoveredEvidenceIds),
  };
}

export function checkUnlockableDeductions(
  caseDef: GroundTruth,
  discoveredEvidenceIds: string[],
  discoveredFactIds: string[],
  alreadyUnlockedIds: string[],
): DeductionCheckResult {
  const evSet = new Set(discoveredEvidenceIds);
  const factSet = new Set(discoveredFactIds);
  const unlockedSet = new Set(alreadyUnlockedIds);
  const newlyUnlocked: DecisiveDeduction[] = [];

  for (const deduction of caseDef.decisiveDeductions) {
    if (unlockedSet.has(deduction.id)) continue;
    const evOk = deduction.requiredEvidenceIds.every((id) => evSet.has(id));
    const factOk = deduction.requiredFactIds.every((id) => factSet.has(id));
    if (evOk && factOk) {
      unlockedSet.add(deduction.id);
      newlyUnlocked.push(deduction);
    }
  }

  const allIds = Array.from(unlockedSet);
  const totalPointsPossible = caseDef.decisiveDeductions.reduce((acc, d) => acc + d.points, 0);
  const totalPointsEarned = caseDef.decisiveDeductions
    .filter((d) => unlockedSet.has(d.id))
    .reduce((acc, d) => acc + d.points, 0);

  return {
    unlockedIds: allIds,
    newlyUnlocked,
    completionPercent:
      caseDef.decisiveDeductions.length === 0
        ? 100
        : Math.round((allIds.length / caseDef.decisiveDeductions.length) * 100),
    totalPointsEarned,
    totalPointsPossible,
  };
}

export function scoreCaseAccusation(
  caseDef: GroundTruth,
  submission: AccusationSubmission,
): EvaluationResult {
  const proof = caseDef.proofConditions;
  const culpritMatched = submission.culpritId === proof.requiredCulpritId;
  const motiveMatched = submission.motiveId === proof.requiredMotiveId;
  const opportunityMatched = submission.opportunityEventId === proof.requiredOpportunityEventId;

  const submittedEv = new Set(submission.supportingEvidenceIds);
  const matchedEvidenceIds = proof.requiredEvidenceIds.filter((id) => submittedEv.has(id));
  const missingEvidenceIds = proof.requiredEvidenceIds.filter((id) => !submittedEv.has(id));

  const misleadingSet = new Set(caseDef.evidence.filter((e) => e.isMisleading).map((e) => e.id));
  const misleadingEvidenceUsedIds = submission.supportingEvidenceIds.filter((id) =>
    misleadingSet.has(id),
  );

  const submittedContra = new Set(submission.contradictoryTestimonyIds);
  const matchedContradictionIds = proof.requiredContradictoryTestimonyIds.filter((id) =>
    submittedContra.has(id),
  );

  const submittedEvents = new Set(submission.keyEventIds);
  const matchedTimelineEventIds = proof.requiredKeyEventIds.filter((id) => submittedEvents.has(id));

  let score = 0;
  if (culpritMatched) score += 35;
  if (motiveMatched) score += 15;
  if (opportunityMatched) score += 15;

  score += Math.round(
    (matchedEvidenceIds.length / Math.max(1, proof.requiredEvidenceIds.length)) * 20,
  );
  score += Math.round(
    (matchedContradictionIds.length / Math.max(1, proof.requiredContradictoryTestimonyIds.length)) *
      10,
  );
  score += Math.round(
    (matchedTimelineEventIds.length / Math.max(1, proof.requiredKeyEventIds.length)) * 5,
  );
  score = Math.max(0, Math.min(100, score - misleadingEvidenceUsedIds.length * 8));

  const solved =
    culpritMatched &&
    matchedEvidenceIds.length >= proof.minimumSupportingEvidenceCount &&
    score >= proof.minimumDeductionScore;

  let verdict: EvaluationResult['verdict'] = 'wrong_culprit';
  if (solved) {
    verdict = 'solved';
  } else if (culpritMatched) {
    verdict =
      matchedEvidenceIds.length < proof.minimumSupportingEvidenceCount
        ? 'insufficient_proof'
        : 'partial';
  }

  let grade: EvaluationResult['grade'] = 'F';
  if (score >= 92 && culpritMatched) grade = 'S';
  else if (score >= 82 && culpritMatched) grade = 'A';
  else if (score >= 70 && culpritMatched) grade = 'B';
  else if (score >= 55) grade = 'C';
  else if (score >= 35) grade = 'D';

  const culpritName =
    caseDef.characters.find((c) => c.id === caseDef.culpritId)?.name ?? caseDef.culpritId;

  return {
    isCorrect: solved,
    verdict,
    score,
    grade,
    culpritMatched,
    motiveMatched,
    opportunityMatched,
    matchedEvidenceIds,
    missingEvidenceIds,
    misleadingEvidenceUsedIds,
    matchedContradictionIds,
    matchedTimelineEventIds,
    xpAwarded: solved ? score * 3 : Math.max(20, Math.round(score * 0.5)),
    feedbackSummary: solved
      ? `Case closed: ${culpritName} was conclusively proven guilty.`
      : culpritMatched
        ? 'Correct suspect identified, yet critical supporting evidence or contradiction proof is missing.'
        : `Accusation rejected: the evidentiary chain does not establish guilt against the accused for ${caseDef.title}.`,
    canonicalReveal: {
      culpritId: caseDef.culpritId,
      motiveSummary: caseDef.motive.summary,
      opportunitySummary: caseDef.opportunity.mechanism,
      keyRevealText: caseDef.motive.detailedReasoning,
    },
  };
}

export function buildCaseReconstruction(
  caseDef: GroundTruth,
  evaluation: EvaluationResult,
): CaseReconstruction {
  const charMap = new Map(caseDef.characters.map((c) => [c.id, c.name]));
  charMap.set(caseDef.victim.id, caseDef.victim.name);
  const locMap = new Map(caseDef.locations.map((l) => [l.id, l.name]));

  const sortedTimeline = [...caseDef.canonicalTimeline].sort((a, b) => a.orderIndex - b.orderIndex);

  const beats: ReconstructionBeat[] = sortedTimeline.map((evt, index) => ({
    step: index + 1,
    timestamp: evt.timestamp,
    title: evt.title,
    narrative: evt.description,
    locationName: locMap.get(evt.locationId) ?? evt.locationId,
    involvedCharacterNames: evt.participantIds.map((id) => charMap.get(id) ?? id),
    tone: evt.isKeyEvent
      ? evt.id === caseDef.opportunity.eventId
        ? 'climax'
        : 'revelation'
      : index === sortedTimeline.length - 1
        ? 'epilogue'
        : 'tension',
  }));

  const culpritName = charMap.get(caseDef.culpritId) ?? caseDef.culpritId;

  let endingType: CaseReconstruction['endingType'] = 'cold_trail';
  let headline = `Case Unresolved — ${caseDef.title}`;
  let epilogueText = `Without an airtight chain of proof, ${culpritName} walks out into the Vesper rain before dawn while the true timeline remains sealed in the Bureau vault.`;

  if (evaluation.verdict === 'solved') {
    endingType = 'triumph';
    headline = `Truth Unmasked — ${culpritName} Apprehended`;
    epilogueText = `Confronted with undeniable forensic evidence and a shattered alibi, ${culpritName} broke under cross-examination. ${caseDef.motive.detailedReasoning}`;
  } else if (evaluation.culpritMatched) {
    endingType = 'flawed_conviction';
    headline = `Fragile Indictment — Proof Incomplete`;
    epilogueText = `You named ${culpritName}, yet defense counsel seized upon unsubstantiated gaps in the evidentiary chain (${evaluation.missingEvidenceIds.length} key clue(s) omitted).`;
  }

  // Spoiler-free report suitable for sharing without exposing culprit identity
  const shareableSummary = [
    `PARADOX — ${caseDef.title}`,
    `Mode: ${caseDef.mode.toUpperCase()} | Difficulty: ${caseDef.difficulty.toUpperCase()}`,
    `Verdict: ${evaluation.verdict.toUpperCase()} | Grade: ${evaluation.grade} (${evaluation.score}/100)`,
    `Evidence Verified: ${evaluation.matchedEvidenceIds.length}/${caseDef.proofConditions.requiredEvidenceIds.length}`,
  ].join('\n');

  return {
    endingType,
    headline,
    epilogueText,
    beats,
    shareableSummary,
  };
}
