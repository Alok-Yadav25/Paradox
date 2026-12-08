import { create } from 'zustand';
import { CaseSchema } from '../game/core/schemas';
import type { CaseCompletionRecord, DailyRecord, GroundTruth } from '../game/core/types';
import {
  loadProfileFromDb,
  recordCaseCompletion,
  recordDailyResult,
  saveProfileToDb,
  type ProfileRecord,
} from '../persistence/db';

export type DetectiveRank =
  'Cadet' | 'Investigator' | 'Inspector' | 'Senior Detective' | 'Mastermind';

export function computeDetectiveRank(xp: number): DetectiveRank {
  if (xp >= 2500) return 'Mastermind';
  if (xp >= 1200) return 'Senior Detective';
  if (xp >= 500) return 'Inspector';
  if (xp >= 150) return 'Investigator';
  return 'Cadet';
}

export interface ProfileState {
  hydrated: boolean;
  detectiveName: string;
  xp: number;
  rank: DetectiveRank;
  currentStreak: number;
  longestStreak: number;
  lastDailyDateKey: string | null;
  solvedCaseIds: string[];
  achievements: Array<{ id: string; title: string; unlockedAt: string }>;
  customCasePacks: GroundTruth[];
  setDetectiveName: (name: string) => void;
  awardXp: (amount: number) => void;
  recordCaseSolved: (completion: CaseCompletionRecord) => Promise<void>;
  recordDailyChallenge: (record: DailyRecord) => Promise<void>;
  unlockAchievement: (id: string, title: string) => void;
  addCustomCasePack: (
    rawCase: unknown,
  ) => { ok: true; caseId: string } | { ok: false; error: string };
  removeCustomCasePack: (caseId: string) => void;
  hydrateProfile: () => Promise<void>;
  resetProfile: () => void;
}

function toProfileRecord(state: ProfileState): ProfileRecord {
  return {
    id: 'detective_profile',
    detectiveName: state.detectiveName,
    xp: state.xp,
    currentStreak: state.currentStreak,
    longestStreak: state.longestStreak,
    lastDailyDateKey: state.lastDailyDateKey,
    solvedCaseIds: state.solvedCaseIds,
    achievements: state.achievements,
    customCases: state.customCasePacks,
  };
}

let profileMutationEpoch = 0;

function persistProfile(state: ProfileState): void {
  void saveProfileToDb(toProfileRecord(state)).catch(() => {
    // Non-fatal in environments without IndexedDB.
  });
}

function isNextUtcDay(prevDateKey: string | null, nextDateKey: string): boolean {
  if (!prevDateKey) return false;
  const prevMs = Date.parse(`${prevDateKey}T00:00:00Z`);
  const nextMs = Date.parse(`${nextDateKey}T00:00:00Z`);
  if (Number.isNaN(prevMs) || Number.isNaN(nextMs)) return false;
  return nextMs - prevMs === 86_400_000;
}

export const useProfileStore = create<ProfileState>((set, get) => ({
  hydrated: false,
  detectiveName: 'Detective Vance',
  xp: 0,
  rank: 'Cadet',
  currentStreak: 0,
  longestStreak: 0,
  lastDailyDateKey: null,
  solvedCaseIds: [],
  achievements: [],
  customCasePacks: [],

  setDetectiveName: (name) => {
    profileMutationEpoch += 1;
    const trimmed = name.trim().slice(0, 48) || 'Detective';
    set({ detectiveName: trimmed });
    persistProfile(get());
  },

  awardXp: (amount) => {
    if (amount <= 0) return;
    profileMutationEpoch += 1;
    set((prev) => {
      const nextXp = prev.xp + Math.round(amount);
      return {
        xp: nextXp,
        rank: computeDetectiveRank(nextXp),
      };
    });
    persistProfile(get());
  },

  recordCaseSolved: async (completion) => {
    profileMutationEpoch += 1;
    set((prev) => {
      const nextSolved =
        completion.culpritMatched && !prev.solvedCaseIds.includes(completion.caseId)
          ? [...prev.solvedCaseIds, completion.caseId]
          : prev.solvedCaseIds;
      const xpGain = completion.culpritMatched
        ? Math.max(50, Math.round(completion.score * 2))
        : 25;
      const nextXp = prev.xp + xpGain;
      return {
        solvedCaseIds: nextSolved,
        xp: nextXp,
        rank: computeDetectiveRank(nextXp),
      };
    });

    await recordCaseCompletion(completion).catch(() => {});
    persistProfile(get());
  },

  recordDailyChallenge: async (record) => {
    profileMutationEpoch += 1;
    set((prev) => {
      let nextStreak = prev.currentStreak;
      if (record.completed) {
        if (prev.lastDailyDateKey === record.dateKey) {
          nextStreak = prev.currentStreak;
        } else if (isNextUtcDay(prev.lastDailyDateKey, record.dateKey)) {
          nextStreak = prev.currentStreak + 1;
        } else {
          nextStreak = 1;
        }
      }
      return {
        currentStreak: nextStreak,
        longestStreak: Math.max(prev.longestStreak, nextStreak),
        lastDailyDateKey: record.completed ? record.dateKey : prev.lastDailyDateKey,
      };
    });

    await recordDailyResult(record).catch(() => {});
    persistProfile(get());
  },

  unlockAchievement: (id, title) => {
    const existing = get().achievements.some((a) => a.id === id);
    if (existing) return;
    profileMutationEpoch += 1;
    set((prev) => ({
      achievements: [...prev.achievements, { id, title, unlockedAt: new Date().toISOString() }],
    }));
    persistProfile(get());
  },

  addCustomCasePack: (rawCase) => {
    const parsed = CaseSchema.safeParse(rawCase);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Case pack failed schema validation.',
      };
    }
    profileMutationEpoch += 1;
    const validCase = parsed.data as GroundTruth;
    set((prev) => ({
      customCasePacks: [
        ...prev.customCasePacks.filter((c) => c.caseId !== validCase.caseId),
        validCase,
      ],
    }));
    persistProfile(get());
    return { ok: true, caseId: validCase.caseId };
  },

  removeCustomCasePack: (caseId) => {
    profileMutationEpoch += 1;
    set((prev) => ({
      customCasePacks: prev.customCasePacks.filter((c) => c.caseId !== caseId),
    }));
    persistProfile(get());
  },

  hydrateProfile: async () => {
    const startEpoch = profileMutationEpoch;
    try {
      const saved = await loadProfileFromDb();
      if (profileMutationEpoch !== startEpoch) {
        set({ hydrated: true });
        return;
      }
      if (saved) {
        const validPacks: GroundTruth[] = [];
        for (const item of saved.customCases ?? []) {
          const parsed = CaseSchema.safeParse(item);
          if (parsed.success) {
            validPacks.push(parsed.data as GroundTruth);
          }
        }
        set({
          hydrated: true,
          detectiveName: saved.detectiveName,
          xp: saved.xp,
          rank: computeDetectiveRank(saved.xp),
          currentStreak: saved.currentStreak,
          longestStreak: saved.longestStreak,
          lastDailyDateKey: saved.lastDailyDateKey,
          solvedCaseIds: saved.solvedCaseIds,
          achievements: saved.achievements,
          customCasePacks: validPacks,
        });
      } else {
        set({ hydrated: true });
      }
    } catch {
      set({ hydrated: true });
    }
  },

  resetProfile: () => {
    profileMutationEpoch += 1;
    set({
      hydrated: true,
      detectiveName: 'Detective Vance',
      xp: 0,
      rank: 'Cadet',
      currentStreak: 0,
      longestStreak: 0,
      lastDailyDateKey: null,
      solvedCaseIds: [],
      achievements: [],
      customCasePacks: [],
    });
    persistProfile(get());
  },
}));
