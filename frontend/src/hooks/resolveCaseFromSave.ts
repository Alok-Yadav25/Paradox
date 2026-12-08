import { parseCaseDefinition } from '../game/core/schemas';
import { validateCase } from '../game/validation';
import type { GroundTruth, SaveGameFile } from '../game/core/types';
import { generateCaseAsync, generateDailyCase, getBuiltInCaseById } from '../game/generation';

/**
 * Resolves the canonical `GroundTruth` case definition for a persisted save slot
 * across built-in campaign/cold cases, custom packs, daily seeds, and procedural seeds.
 */
export async function resolveCaseFromSave(
  save: SaveGameFile,
  customCasePacks: readonly GroundTruth[] = [],
): Promise<GroundTruth> {
  if (save.caseDefinition) {
    const caseDef = parseCaseDefinition(save.caseDefinition);
    if (caseDef.caseId !== save.caseId || !validateCase(caseDef).valid) {
      throw new Error('Saved case definition is invalid or does not match this checkpoint.');
    }
    return caseDef;
  }
  const builtIn = getBuiltInCaseById(save.caseId);
  if (builtIn) {
    return builtIn;
  }

  const customMatch = customCasePacks.find((c) => c.caseId === save.caseId);
  if (customMatch) {
    return customMatch;
  }

  if (save.mode === 'custom') {
    throw new Error(
      'This legacy custom save needs its original case pack. Import the case pack in the Case Studio first.',
    );
  }

  if (save.mode === 'daily') {
    const todayDaily = generateDailyCase();
    if (todayDaily.caseId === save.caseId) {
      return todayDaily;
    }
  }

  const generated = await generateCaseAsync({
    seed: save.caseSeed,
    difficulty: save.difficulty,
    mode: save.mode,
    caseIdOverride: save.caseId,
    titleOverride: save.caseTitle,
  });
  return generated.caseDef;
}
