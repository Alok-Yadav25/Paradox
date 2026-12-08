import Dexie, { type Table } from 'dexie';
import { hashSeed } from '../game/core/rng';
import { SaveExportBundleSchema, SaveGameSchema } from '../game/core/schemas';
import type {
  CaseCompletionRecord,
  DailyRecord,
  SaveExportBundle,
  SaveGameFile,
  SettingsRecord,
} from '../game/core/types';

export const MAX_EXPORT_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB guard
export const SAVE_SCHEMA_VERSION = '1.1.0';

export interface ProfileRecord {
  id: string;
  detectiveName: string;
  xp: number;
  currentStreak: number;
  longestStreak: number;
  lastDailyDateKey: string | null;
  solvedCaseIds: string[];
  achievements: Array<{
    id: string;
    title: string;
    unlockedAt: string;
  }>;
  customCases: unknown[];
}

export class StorageQuotaError extends Error {
  constructor(
    message = 'Browser storage quota exceeded. Free local save slots or export your archive.',
  ) {
    super(message);
    this.name = 'StorageQuotaError';
  }
}

export class SaveImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveImportError';
  }
}

export class ParadoxDatabase extends Dexie {
  saves!: Table<SaveGameFile, string>;
  completions!: Table<CaseCompletionRecord, string>;
  dailyRecords!: Table<DailyRecord, string>;
  settings!: Table<SettingsRecord, string>;
  profile!: Table<ProfileRecord, string>;

  constructor(name = 'ParadoxDetectiveDB') {
    super(name);

    this.version(1)
      .stores({
        saves: 'saveId, slotType, slotIndex, caseId, savedAt',
        completions: 'id, caseId, mode, completedAt, score',
        dailyRecords: 'dateKey, caseId, completed',
        settings: 'id',
        profile: 'id',
      })
      .upgrade(async (tx) => {
        // Schema v1 baseline migration hook for future upgrades.
        const existingSaves = await tx.table('saves').toArray();
        for (const save of existingSaves as SaveGameFile[]) {
          if (!save.schemaVersion) {
            await tx.table('saves').put({
              ...save,
              schemaVersion: SAVE_SCHEMA_VERSION,
            });
          }
        }
      });
  }
}

let defaultDbInstance: ParadoxDatabase | null = null;

export function getParadoxDb(): ParadoxDatabase {
  if (!defaultDbInstance) {
    defaultDbInstance = new ParadoxDatabase();
  }
  return defaultDbInstance;
}

export function createParadoxDb(name: string): ParadoxDatabase {
  return new ParadoxDatabase(name);
}

/**
 * Computes a deterministic integrity checksum over canonical save fields
 * so corrupt or manually mangled saves are safely detected on load.
 */
function computeLegacySaveChecksum(save: Omit<SaveGameFile, 'checksum'>): string {
  const canonicalPayload = JSON.stringify({
    schemaVersion: save.schemaVersion,
    saveId: save.saveId,
    slotType: save.slotType,
    slotIndex: save.slotIndex,
    savedAt: save.savedAt,
    playTimeSeconds: save.playTimeSeconds,
    caseId: save.caseId,
    caseSeed: save.caseSeed,
    currentPhase: save.currentPhase,
    currentLocationId: save.currentLocationId,
    discoveredEvidenceIds: save.discoveredEvidenceIds,
    inspectedEvidenceIds: save.inspectedEvidenceIds,
    solvedForensicIds: save.solvedForensicIds,
    discoveredFactIds: save.discoveredFactIds,
    unlockedLocationIds: save.unlockedLocationIds,
    unlockedDeductionIds: save.unlockedDeductionIds,
    characterStates: save.characterStates,
    notes: save.notes,
    dialogueHistory: save.dialogueHistory,
  });

  const primaryHash = hashSeed(canonicalPayload).toString(16).padStart(8, '0');
  const lengthTag = canonicalPayload.length.toString(16).padStart(6, '0');
  return `px1-${primaryHash}-${lengthTag}`;
}

export function computeSaveChecksum(save: Omit<SaveGameFile, 'checksum'>): string {
  const payload = JSON.stringify(save);
  return `px2-${hashSeed(payload).toString(16).padStart(8, '0')}-${payload.length.toString(16)}`;
}

export function attachSaveChecksum(save: SaveGameFile): SaveGameFile {
  const { checksum: _ignored, ...withoutChecksum } = save;
  return {
    ...withoutChecksum,
    checksum: computeSaveChecksum(withoutChecksum),
  };
}

export function verifySaveIntegrity(save: SaveGameFile): boolean {
  const parsed = SaveGameSchema.safeParse(save);
  if (!parsed.success) {
    return false;
  }
  if (!save.checksum) {
    return true;
  }
  const { checksum, ...withoutChecksum } = save;
  return (
    (checksum.startsWith('px1-')
      ? computeLegacySaveChecksum(withoutChecksum)
      : computeSaveChecksum(withoutChecksum)) === checksum
  );
}

function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err ? String((err as { name: unknown }).name) : '';
  const message = 'message' in err ? String((err as { message: unknown }).message) : '';
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    message.toLowerCase().includes('quota')
  );
}

async function runWithQuotaHandling<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new StorageQuotaError();
    }
    throw err;
  }
}

export async function saveGameSlot(
  save: SaveGameFile,
  db: ParadoxDatabase = getParadoxDb(),
): Promise<SaveGameFile> {
  const validated = SaveGameSchema.parse(save) as SaveGameFile;
  const signed = attachSaveChecksum(validated);
  await runWithQuotaHandling(() => db.saves.put(signed));
  return signed;
}

export async function saveAutoSave(
  save: Omit<SaveGameFile, 'saveId' | 'slotType' | 'slotIndex'>,
  db: ParadoxDatabase = getParadoxDb(),
): Promise<SaveGameFile> {
  return saveGameSlot(
    {
      ...save,
      saveId: `auto_${save.caseId}`,
      slotType: 'auto',
      slotIndex: 0,
    },
    db,
  );
}

export async function saveManualSlot(
  slotIndex: number,
  save: Omit<SaveGameFile, 'saveId' | 'slotType' | 'slotIndex'>,
  db: ParadoxDatabase = getParadoxDb(),
): Promise<SaveGameFile> {
  if (slotIndex < 1 || slotIndex > 20) {
    throw new RangeError('Manual save slot index must be between 1 and 20.');
  }
  return saveGameSlot(
    {
      ...save,
      saveId: `manual_${slotIndex}`,
      slotType: 'manual',
      slotIndex,
    },
    db,
  );
}

export interface LoadSaveResult {
  save: SaveGameFile | null;
  corrupted: boolean;
  errorMessage?: string;
}

export async function loadSaveSlot(
  saveId: string,
  db: ParadoxDatabase = getParadoxDb(),
): Promise<LoadSaveResult> {
  const raw = await db.saves.get(saveId);
  if (!raw) {
    return { save: null, corrupted: false };
  }
  if (!verifySaveIntegrity(raw)) {
    return {
      save: null,
      corrupted: true,
      errorMessage: `Save slot "${saveId}" failed schema or checksum integrity verification.`,
    };
  }
  return { save: raw, corrupted: false };
}

export async function listValidSaves(
  db: ParadoxDatabase = getParadoxDb(),
): Promise<{ saves: SaveGameFile[]; corruptedIds: string[] }> {
  const rows = await db.saves.orderBy('savedAt').reverse().toArray();
  const saves: SaveGameFile[] = [];
  const corruptedIds: string[] = [];

  for (const row of rows) {
    if (verifySaveIntegrity(row)) {
      saves.push(row);
    } else if (row && typeof row === 'object' && 'saveId' in row) {
      corruptedIds.push(String(row.saveId));
    }
  }

  return { saves, corruptedIds };
}

export async function deleteSaveSlot(
  saveId: string,
  db: ParadoxDatabase = getParadoxDb(),
): Promise<void> {
  await db.saves.delete(saveId);
}

export async function recordCaseCompletion(
  record: CaseCompletionRecord,
  db: ParadoxDatabase = getParadoxDb(),
): Promise<void> {
  await runWithQuotaHandling(() => db.completions.put(record));
}

export async function listCaseCompletions(
  db: ParadoxDatabase = getParadoxDb(),
): Promise<CaseCompletionRecord[]> {
  return db.completions.orderBy('completedAt').reverse().toArray();
}

export async function recordDailyResult(
  record: DailyRecord,
  db: ParadoxDatabase = getParadoxDb(),
): Promise<void> {
  await runWithQuotaHandling(() => db.dailyRecords.put(record));
}

export async function listDailyRecords(
  db: ParadoxDatabase = getParadoxDb(),
): Promise<DailyRecord[]> {
  return db.dailyRecords.orderBy('dateKey').reverse().toArray();
}

export async function saveSettingsToDb(
  settings: SettingsRecord,
  db: ParadoxDatabase = getParadoxDb(),
): Promise<void> {
  await runWithQuotaHandling(() => db.settings.put(settings));
}

export async function loadSettingsFromDb(
  db: ParadoxDatabase = getParadoxDb(),
): Promise<SettingsRecord | null> {
  const row = await db.settings.get('user_settings');
  return row ?? null;
}

export async function saveProfileToDb(
  profile: ProfileRecord,
  db: ParadoxDatabase = getParadoxDb(),
): Promise<void> {
  await runWithQuotaHandling(() => db.profile.put(profile));
}

export async function loadProfileFromDb(
  db: ParadoxDatabase = getParadoxDb(),
): Promise<ProfileRecord | null> {
  const row = await db.profile.get('detective_profile');
  return row ?? null;
}

export function getUtf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

export async function exportArchiveJson(db: ParadoxDatabase = getParadoxDb()): Promise<string> {
  const [{ saves }, completions, dailyRecords, settings] = await Promise.all([
    listValidSaves(db),
    listCaseCompletions(db),
    listDailyRecords(db),
    loadSettingsFromDb(db),
  ]);

  const bundle: SaveExportBundle = {
    exportVersion: SAVE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    saves,
    completions,
    dailyRecords,
    settings: settings ?? undefined,
  };

  const json = JSON.stringify(bundle, null, 2);
  if (getUtf8ByteLength(json) > MAX_EXPORT_IMPORT_BYTES) {
    throw new SaveImportError('Export bundle exceeds the 2 MB maximum archive limit.');
  }
  return json;
}

export interface ImportArchiveResult {
  importedSaves: number;
  importedCompletions: number;
  importedDailyRecords: number;
  skippedCorruptSaves: number;
}

export async function importArchiveJson(
  rawJson: string,
  db: ParadoxDatabase = getParadoxDb(),
): Promise<ImportArchiveResult> {
  if (getUtf8ByteLength(rawJson) > MAX_EXPORT_IMPORT_BYTES) {
    throw new SaveImportError('Import rejected: file exceeds the 2 MB maximum size limit.');
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawJson);
  } catch {
    throw new SaveImportError('Import rejected: invalid JSON payload.');
  }

  const parsedBundle = SaveExportBundleSchema.safeParse(parsedRaw);
  if (!parsedBundle.success) {
    throw new SaveImportError(
      `Import rejected: archive does not match save schema (${parsedBundle.error.issues[0]?.message ?? 'invalid structure'}).`,
    );
  }

  const bundle = parsedBundle.data as SaveExportBundle;
  const validSaves: SaveGameFile[] = [];
  let skippedCorruptSaves = 0;

  for (const save of bundle.saves) {
    if (save.checksum && !verifySaveIntegrity(save)) {
      skippedCorruptSaves += 1;
      continue;
    }
    validSaves.push(attachSaveChecksum(save));
  }

  const completions = bundle.completions ?? [];
  const dailyRecords = bundle.dailyRecords ?? [];

  await runWithQuotaHandling(() =>
    db.transaction('rw', [db.saves, db.completions, db.dailyRecords], async () => {
      if (validSaves.length > 0) {
        await db.saves.bulkPut(validSaves);
      }
      if (completions.length > 0) {
        await db.completions.bulkPut(completions);
      }
      if (dailyRecords.length > 0) {
        await db.dailyRecords.bulkPut(dailyRecords);
      }
    }),
  );

  return {
    importedSaves: validSaves.length,
    importedCompletions: completions.length,
    importedDailyRecords: dailyRecords.length,
    skippedCorruptSaves,
  };
}

export async function wipeAllLocalSaves(db: ParadoxDatabase = getParadoxDb()): Promise<void> {
  await db.transaction(
    'rw',
    [db.saves, db.completions, db.dailyRecords, db.settings, db.profile],
    async () => {
      await Promise.all([
        db.saves.clear(),
        db.completions.clear(),
        db.dailyRecords.clear(),
        db.settings.clear(),
        db.profile.clear(),
      ]);
    },
  );
}
