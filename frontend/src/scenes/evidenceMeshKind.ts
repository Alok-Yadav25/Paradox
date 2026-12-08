import type { Evidence } from '../game/core/types';

export type EvidenceMeshKind =
  'photograph' | 'document' | 'keycard' | 'cassette' | 'ledger' | 'pocketwatch' | 'vial';

export function resolveEvidenceMeshKind(evidence: Evidence): EvidenceMeshKind {
  const nameAndId = `${evidence.id} ${evidence.name}`.toLowerCase();
  const desc = evidence.description.toLowerCase();

  if (
    evidence.category === 'audio' ||
    nameAndId.includes('cassette') ||
    nameAndId.includes('tape') ||
    nameAndId.includes('reel')
  ) {
    return 'cassette';
  }
  if (
    evidence.category === 'digital' ||
    nameAndId.includes('card') ||
    nameAndId.includes('badge')
  ) {
    return 'keycard';
  }
  if (
    nameAndId.includes('watch') ||
    nameAndId.includes('clock') ||
    nameAndId.includes('pendulum') ||
    nameAndId.includes('cufflink')
  ) {
    return 'pocketwatch';
  }
  if (
    nameAndId.includes('photo') ||
    nameAndId.includes('frame') ||
    nameAndId.includes('portrait')
  ) {
    return 'photograph';
  }
  if (
    evidence.category === 'financial' ||
    nameAndId.includes('ledger') ||
    nameAndId.includes('book') ||
    nameAndId.includes('journal')
  ) {
    return 'ledger';
  }
  if (
    evidence.category === 'biological' ||
    nameAndId.includes('vial') ||
    nameAndId.includes('blood') ||
    nameAndId.includes('mud') ||
    nameAndId.includes('bootprint') ||
    nameAndId.includes('soil')
  ) {
    return 'vial';
  }
  if (nameAndId.includes('key')) {
    return 'keycard';
  }
  if (evidence.category === 'forensic' || desc.includes('spectrometry')) {
    return 'vial';
  }
  return 'document';
}
