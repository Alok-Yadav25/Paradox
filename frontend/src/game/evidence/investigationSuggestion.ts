import type { GroundTruth } from '../core/types';
import {
  getDiscoverableEvidenceForLocation,
  getUninspectedEvidence,
  getAvailableForensicPuzzles,
  type InvestigationProgressSnapshot,
} from './evidenceHelpers';

export interface InvestigationSuggestion {
  title: string;
  message: string;
  tool: 'explore' | 'interrogate' | 'board' | 'forensics' | 'accuse';
  label: string;
}

/** Spoiler-free recommendations use only reachable locations and already collected exhibits. */
export function getInvestigationSuggestion(
  caseDef: GroundTruth,
  progress: InvestigationProgressSnapshot,
): InvestigationSuggestion {
  const uninspected = getUninspectedEvidence(caseDef, progress)[0];
  if (uninspected)
    return {
      title: 'Take a closer look',
      message: `You collected ${uninspected.name}. Examine its details before drawing a conclusion.`,
      tool: 'explore',
      label: 'Review collected evidence',
    };
  const reachable = caseDef.locations.find(
    (location) =>
      progress.unlockedLocationIds.includes(location.id) &&
      getDiscoverableEvidenceForLocation(caseDef, location.id, progress).length > 0,
  );
  if (reachable)
    return {
      title: 'Follow an open lead',
      message: `There are still objects to examine at ${reachable.name}. Use Observe or the labelled hotspot buttons to look around.`,
      tool: 'explore',
      label: 'Return to the scene',
    };
  if (getAvailableForensicPuzzles(caseDef, progress).length)
    return {
      title: 'Let the evidence speak',
      message:
        'A collected exhibit is ready for laboratory analysis. Complete its puzzle and log the findings.',
      tool: 'forensics',
      label: 'Open the forensic lab',
    };
  if (
    caseDef.characters.some((character) => !progress.characterStates[character.id]?.interviewCount)
  )
    return {
      title: 'Hear every account',
      message:
        'Some witnesses have not been interviewed. Ask for an alibi, build rapport, and compare what they say with your evidence.',
      tool: 'interrogate',
      label: 'Interview witnesses',
    };
  if (progress.unlockedDeductionIds.length === caseDef.decisiveDeductions.length)
    return {
      title: 'Review your case',
      message:
        'Your decisive deductions are available. Review the timeline, then assemble a culprit, motive, opportunity, exhibits, and explanation before committing.',
      tool: 'accuse',
      label: 'Prepare your accusation',
    };
  return {
    title: 'Compare what you know',
    message:
      'Connect collected evidence to the statements it supports or challenges. Revisit interviews with relevant exhibits and check missing periods on the timeline.',
    tool: 'board',
    label: 'Open your evidence board',
  };
}
