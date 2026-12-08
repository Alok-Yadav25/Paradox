import type { EvaluationResult, GroundTruth, TimelineEvent } from '../game/core/types';

export interface ReconstructionBeat {
  id: string;
  timestamp: string;
  title: string;
  narration: string;
  locationName: string;
  participantIds: string[];
  isKeyBeat: boolean;
}

export function buildReconstructionBeats(
  caseDef: GroundTruth,
  evaluation?: EvaluationResult | null,
): ReconstructionBeat[] {
  const locationMap = new Map(caseDef.locations.map((l) => [l.id, l.name]));
  const culprit = caseDef.characters.find((c) => c.id === caseDef.culpritId);

  const sortedEvents: TimelineEvent[] = [...caseDef.canonicalTimeline].sort(
    (a, b) => a.orderIndex - b.orderIndex,
  );

  const beats: ReconstructionBeat[] = sortedEvents.map((evt) => ({
    id: evt.id,
    timestamp: evt.timestamp,
    title: evt.title,
    narration: evt.description,
    locationName: locationMap.get(evt.locationId) ?? evt.locationId,
    participantIds: evt.participantIds,
    isKeyBeat: evt.isKeyEvent,
  }));

  beats.push({
    id: 'beat_verdict_reveal',
    timestamp: 'CASE CLOSED',
    title: `Truth Unmasked: ${culprit?.name ?? caseDef.culpritId}`,
    narration: evaluation?.canonicalReveal.keyRevealText ?? caseDef.motive.detailedReasoning,
    locationName: locationMap.get(caseDef.incident.locationId) ?? 'Crime Scene',
    participantIds: [caseDef.culpritId],
    isKeyBeat: true,
  });

  return beats;
}
