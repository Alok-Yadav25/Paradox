import { create } from 'zustand';
import type {
  AccusationSubmission,
  BoardLayout,
  CharacterSaveState,
  DialogueEntry,
  DialogueResponse,
  EvaluationResult,
  GamePhase,
  GroundTruth,
  PlayerNote,
  SaveGameFile,
  TimelineProgress,
} from '../game/core/types';
import { SAVE_SCHEMA_VERSION } from '../persistence/db';

export interface GameState {
  activeCase: GroundTruth | null;
  currentPhase: GamePhase;
  currentLocationId: string;
  playTimeSeconds: number;
  discoveredEvidenceIds: string[];
  inspectedEvidenceIds: string[];
  solvedForensicIds: string[];
  discoveredFactIds: string[];
  unlockedLocationIds: string[];
  unlockedDeductionIds: string[];
  pinnedEvidenceIds: string[];
  characterStates: Record<string, CharacterSaveState>;
  boardLayout: BoardLayout;
  notes: PlayerNote[];
  dialogueHistory: DialogueEntry[];
  lastEvaluation: EvaluationResult | null;

  accusationDraft: Partial<AccusationSubmission> | null;
  timelineProgress: TimelineProgress;
  timeLimitSeconds: number | null;
  hintsUsed: number;
  unlockedHintTier: number;
  updateAccusationDraft: (draft: Partial<AccusationSubmission>) => void;
  updateTimelineProgress: (progress: TimelineProgress) => void;
  configureTimeLimit: (seconds: number) => void;
  unlockNextHint: (maxHints: number | null) => void;
  startCase: (caseDef: GroundTruth, timeLimitSeconds?: number) => void;
  setPhase: (phase: GamePhase) => void;
  tickPlayTime: (deltaSeconds: number) => void;
  moveToLocation: (locationId: string) => boolean;
  discoverEvidence: (evidenceId: string) => void;
  inspectEvidence: (evidenceId: string, revealsFactIds?: string[]) => void;
  completeForensicPuzzle: (evidenceId: string) => void;
  discoverFact: (factId: string) => void;
  togglePinEvidence: (evidenceId: string) => void;
  applyDialogueResult: (
    characterId: string,
    playerQuestion: string,
    response: DialogueResponse,
    presentedEvidenceIds?: string[],
  ) => void;
  evaluateDecisiveDeductions: () => string[];
  addNote: (title: string, body: string, linkedEntityIds?: string[]) => string;
  updateNote: (
    id: string,
    patch: Partial<Pick<PlayerNote, 'title' | 'body' | 'linkedEntityIds'>>,
  ) => void;
  deleteNote: (id: string) => void;
  updateBoardLayout: (layout: BoardLayout) => void;
  evaluateAccusation: (submission: AccusationSubmission) => EvaluationResult;
  buildSaveSnapshot: (slotType: 'auto' | 'manual', slotIndex: number) => SaveGameFile;
  restoreFromSave: (caseDef: GroundTruth, save: SaveGameFile) => void;
  resetGame: () => void;
}

function clampStat(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

function appendUnique(list: readonly string[], item: string): string[] {
  return list.includes(item) ? [...list] : [...list, item];
}

function mergeUnique(list: readonly string[], additions: readonly string[]): string[] {
  const next = new Set(list);
  for (const item of additions) {
    next.add(item);
  }
  return Array.from(next);
}

function buildInitialCharacterStates(caseDef: GroundTruth): Record<string, CharacterSaveState> {
  const states: Record<string, CharacterSaveState> = {};
  for (const char of caseDef.characters) {
    states[char.id] = {
      trust: char.initialTrust,
      stress: char.stress,
      cooperation: char.cooperation,
      emotionalState: char.emotionalState.primary,
      disclosedFactIds: [],
      interviewCount: 0,
    };
  }
  return states;
}

function computeUnlockedLocations(
  caseDef: GroundTruth,
  discoveredEvidenceIds: readonly string[],
  discoveredFactIds: readonly string[],
): string[] {
  const evSet = new Set(discoveredEvidenceIds);
  const factSet = new Set(discoveredFactIds);

  return caseDef.locations
    .filter((loc) => {
      if (loc.unlockedByDefault) return true;
      const reqEv = loc.unlockCondition?.requiredEvidenceIds ?? [];
      const reqFact = loc.unlockCondition?.requiredFactIds ?? [];
      return reqEv.every((id) => evSet.has(id)) && reqFact.every((id) => factSet.has(id));
    })
    .map((loc) => loc.id);
}

export const useGameStore = create<GameState>((set, get) => ({
  activeCase: null,
  currentPhase: 'briefing',
  currentLocationId: '',
  playTimeSeconds: 0,
  discoveredEvidenceIds: [],
  inspectedEvidenceIds: [],
  solvedForensicIds: [],
  discoveredFactIds: [],
  unlockedLocationIds: [],
  unlockedDeductionIds: [],
  pinnedEvidenceIds: [],
  characterStates: {},
  boardLayout: { nodes: [], edges: [] },
  notes: [],
  dialogueHistory: [],
  lastEvaluation: null,
  accusationDraft: null,
  timelineProgress: {
    caseId: null,
    orderIds: [],
    customClaims: [],
    tagOverrides: {},
    compareIds: [],
  },
  timeLimitSeconds: null,
  hintsUsed: 0,
  unlockedHintTier: 0,

  updateAccusationDraft: (accusationDraft) => set({ accusationDraft }),
  updateTimelineProgress: (timelineProgress) => set({ timelineProgress }),
  configureTimeLimit: (seconds) =>
    set({ timeLimitSeconds: Math.max(60, Math.min(86400, Math.round(seconds))) }),
  unlockNextHint: (maxHints) =>
    set((state) => {
      if (state.unlockedHintTier >= 5 || (maxHints !== null && state.hintsUsed >= maxHints))
        return state;
      return { unlockedHintTier: state.unlockedHintTier + 1, hintsUsed: state.hintsUsed + 1 };
    }),

  startCase: (caseDef, timeLimitSeconds) => {
    const unlockedLocations = caseDef.locations
      .filter((loc) => loc.unlockedByDefault)
      .map((loc) => loc.id);
    const startingLocation = unlockedLocations[0] ?? caseDef.locations[0]?.id ?? '';

    set({
      activeCase: caseDef,
      currentPhase: 'briefing',
      currentLocationId: startingLocation,
      playTimeSeconds: 0,
      discoveredEvidenceIds: [],
      inspectedEvidenceIds: [],
      solvedForensicIds: [],
      discoveredFactIds: [],
      unlockedLocationIds: unlockedLocations,
      unlockedDeductionIds: [],
      pinnedEvidenceIds: [],
      characterStates: buildInitialCharacterStates(caseDef),
      boardLayout: { nodes: [], edges: [] },
      notes: [],
      dialogueHistory: [],
      lastEvaluation: null,
      accusationDraft: null,
      timelineProgress: {
        caseId: null,
        orderIds: [],
        customClaims: [],
        tagOverrides: {},
        compareIds: [],
      },
      timeLimitSeconds: timeLimitSeconds ?? null,
      hintsUsed: 0,
      unlockedHintTier: 0,
    });
  },

  setPhase: (currentPhase) => {
    if (get().currentPhase !== 'resolved') set({ currentPhase });
  },

  tickPlayTime: (deltaSeconds) => {
    if (deltaSeconds <= 0 || !Number.isFinite(deltaSeconds)) return;
    set((prev) => ({ playTimeSeconds: prev.playTimeSeconds + deltaSeconds }));
  },

  moveToLocation: (locationId) => {
    const state = get();
    if (!state.activeCase) return false;
    const unlocked = mergeUnique(
      state.unlockedLocationIds,
      computeUnlockedLocations(
        state.activeCase,
        state.discoveredEvidenceIds,
        state.discoveredFactIds,
      ),
    );
    if (!unlocked.includes(locationId)) {
      return false;
    }
    set({
      currentLocationId: locationId,
      unlockedLocationIds: unlocked,
    });
    return true;
  },

  discoverEvidence: (evidenceId) => {
    set((prev) => {
      if (!prev.activeCase?.evidence.some((evidence) => evidence.id === evidenceId)) return prev;
      const nextEvidence = appendUnique(prev.discoveredEvidenceIds, evidenceId);
      const nextLocations = mergeUnique(
        prev.unlockedLocationIds,
        computeUnlockedLocations(prev.activeCase, nextEvidence, prev.discoveredFactIds),
      );
      return {
        discoveredEvidenceIds: nextEvidence,
        unlockedLocationIds: nextLocations,
      };
    });
    get().evaluateDecisiveDeductions();
  },

  inspectEvidence: (evidenceId, revealsFactIds) => {
    set((prev) => {
      if (!prev.activeCase) return prev;
      const evidenceDef = prev.activeCase.evidence.find((e) => e.id === evidenceId);
      if (!evidenceDef) return prev;
      const detailFacts = evidenceDef
        ? evidenceDef.inspectableDetails.flatMap((d) => d.revealsFactIds)
        : [];
      const nextEvidence = appendUnique(prev.discoveredEvidenceIds, evidenceId);
      const nextInspected = appendUnique(prev.inspectedEvidenceIds, evidenceId);
      const requestedFacts = revealsFactIds ?? detailFacts;
      const nextFacts = mergeUnique(
        prev.discoveredFactIds,
        requestedFacts.filter((id) => detailFacts.includes(id)),
      );
      const nextLocations = mergeUnique(
        prev.unlockedLocationIds,
        computeUnlockedLocations(prev.activeCase, nextEvidence, nextFacts),
      );
      return {
        discoveredEvidenceIds: nextEvidence,
        inspectedEvidenceIds: nextInspected,
        discoveredFactIds: nextFacts,
        unlockedLocationIds: nextLocations,
      };
    });
    get().evaluateDecisiveDeductions();
  },

  completeForensicPuzzle: (evidenceId) => {
    set((prev) => {
      const evidence = prev.activeCase?.evidence.find((item) => item.id === evidenceId);
      if (
        !evidence ||
        evidence.forensicPuzzleType === 'none' ||
        !prev.discoveredEvidenceIds.includes(evidenceId)
      )
        return prev;
      return {
        discoveredEvidenceIds: appendUnique(prev.discoveredEvidenceIds, evidenceId),
        inspectedEvidenceIds: appendUnique(prev.inspectedEvidenceIds, evidenceId),
        solvedForensicIds: appendUnique(prev.solvedForensicIds, evidenceId),
      };
    });
    get().evaluateDecisiveDeductions();
  },

  discoverFact: (factId) => {
    set((prev) => {
      if (!prev.activeCase) return prev;
      const nextFacts = appendUnique(prev.discoveredFactIds, factId);
      const nextLocations = mergeUnique(
        prev.unlockedLocationIds,
        computeUnlockedLocations(prev.activeCase, prev.discoveredEvidenceIds, nextFacts),
      );
      return {
        discoveredFactIds: nextFacts,
        unlockedLocationIds: nextLocations,
      };
    });
    get().evaluateDecisiveDeductions();
  },

  togglePinEvidence: (evidenceId) => {
    set((prev) => {
      const exists = prev.pinnedEvidenceIds.includes(evidenceId);
      return {
        pinnedEvidenceIds: exists
          ? prev.pinnedEvidenceIds.filter((id) => id !== evidenceId)
          : [...prev.pinnedEvidenceIds, evidenceId],
      };
    });
  },

  applyDialogueResult: (characterId, playerQuestion, response, presentedEvidenceIds = []) => {
    const timestamp = new Date().toISOString();
    set((prev) => {
      const currentChar = prev.characterStates[characterId] ?? {
        trust: 50,
        stress: 30,
        cooperation: 50,
        emotionalState: 'guarded',
        disclosedFactIds: [],
        interviewCount: 0,
      };

      const updatedChar: CharacterSaveState = {
        trust: clampStat(currentChar.trust + response.trust_delta),
        stress: clampStat(currentChar.stress + response.stress_delta),
        cooperation: clampStat(currentChar.cooperation + response.cooperation_delta),
        emotionalState: response.emotional_tone,
        disclosedFactIds: mergeUnique(currentChar.disclosedFactIds, response.disclosed_fact_ids),
        interviewCount: currentChar.interviewCount + 1,
        lastTopic: playerQuestion.slice(0, 80),
      };

      const turnId = `${characterId}-${updatedChar.interviewCount}-${prev.dialogueHistory.length}`;
      const playerEntry: DialogueEntry = {
        id: `q-${turnId}`,
        characterId,
        speaker: 'player',
        text: playerQuestion,
        timestamp,
        presentedEvidenceIds,
      };
      const charEntry: DialogueEntry = {
        id: `a-${turnId}`,
        characterId,
        speaker: 'character',
        text: response.dialogue_text,
        timestamp,
        disclosedFactIds: response.disclosed_fact_ids,
      };

      const nextFacts = mergeUnique(prev.discoveredFactIds, response.disclosed_fact_ids);
      const nextLocations = prev.activeCase
        ? mergeUnique(
            prev.unlockedLocationIds,
            computeUnlockedLocations(prev.activeCase, prev.discoveredEvidenceIds, nextFacts),
          )
        : prev.unlockedLocationIds;

      return {
        characterStates: {
          ...prev.characterStates,
          [characterId]: updatedChar,
        },
        discoveredFactIds: nextFacts,
        unlockedLocationIds: nextLocations,
        dialogueHistory: [...prev.dialogueHistory, playerEntry, charEntry],
      };
    });
    get().evaluateDecisiveDeductions();
  },

  evaluateDecisiveDeductions: () => {
    const state = get();
    if (!state.activeCase) return [];

    const evSet = new Set(state.discoveredEvidenceIds);
    const factSet = new Set(state.discoveredFactIds);
    const newlyUnlocked: string[] = [];

    for (const deduction of state.activeCase.decisiveDeductions) {
      if (state.unlockedDeductionIds.includes(deduction.id)) continue;
      const hasAllEvidence = deduction.requiredEvidenceIds.every((id) => evSet.has(id));
      const hasAllFacts = deduction.requiredFactIds.every((id) => factSet.has(id));
      if (hasAllEvidence && hasAllFacts) {
        newlyUnlocked.push(deduction.id);
      }
    }

    if (newlyUnlocked.length > 0) {
      set((prev) => ({
        unlockedDeductionIds: mergeUnique(prev.unlockedDeductionIds, newlyUnlocked),
      }));
    }

    return newlyUnlocked;
  },

  addNote: (title, body, linkedEntityIds = []) => {
    const id = `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const note: PlayerNote = {
      id,
      title,
      body,
      linkedEntityIds,
      updatedAt: new Date().toISOString(),
    };
    set((prev) => ({ notes: [...prev.notes, note] }));
    return id;
  },

  updateNote: (id, patch) => {
    set((prev) => ({
      notes: prev.notes.map((n) =>
        n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n,
      ),
    }));
  },

  deleteNote: (id) => {
    set((prev) => ({
      notes: prev.notes.filter((n) => n.id !== id),
    }));
  },

  updateBoardLayout: (boardLayout) => set({ boardLayout }),

  evaluateAccusation: (submission) => {
    const activeCase = get().activeCase;
    if (!activeCase) {
      throw new Error('No active case loaded to evaluate accusation.');
    }

    const proof = activeCase.proofConditions;
    const culpritMatched = submission.culpritId === proof.requiredCulpritId;
    const motiveMatched = submission.motiveId === proof.requiredMotiveId;
    const opportunityMatched = submission.opportunityEventId === proof.requiredOpportunityEventId;

    const submittedEv = new Set(submission.supportingEvidenceIds);
    const matchedEvidenceIds = proof.requiredEvidenceIds.filter((id) => submittedEv.has(id));
    const missingEvidenceIds = proof.requiredEvidenceIds.filter((id) => !submittedEv.has(id));

    const misleadingSet = new Set(
      activeCase.evidence.filter((e) => e.isMisleading).map((e) => e.id),
    );
    const misleadingEvidenceUsedIds = submission.supportingEvidenceIds.filter((id) =>
      misleadingSet.has(id),
    );

    const submittedContradictions = new Set(submission.contradictoryTestimonyIds);
    const matchedContradictionIds = proof.requiredContradictoryTestimonyIds.filter((id) =>
      submittedContradictions.has(id),
    );

    const submittedEvents = new Set(submission.keyEventIds);
    const matchedTimelineEventIds = proof.requiredKeyEventIds.filter((id) =>
      submittedEvents.has(id),
    );

    let score = 0;
    if (culpritMatched) score += 35;
    if (motiveMatched) score += 15;
    if (opportunityMatched) score += 15;

    const evDenominator = Math.max(1, proof.requiredEvidenceIds.length);
    score += Math.round((matchedEvidenceIds.length / evDenominator) * 20);

    const contraDenom = Math.max(1, proof.requiredContradictoryTestimonyIds.length);
    score += Math.round((matchedContradictionIds.length / contraDenom) * 10);

    const eventDenom = Math.max(1, proof.requiredKeyEventIds.length);
    score += Math.round((matchedTimelineEventIds.length / eventDenom) * 5);

    score = Math.max(0, Math.min(100, score - misleadingEvidenceUsedIds.length * 8));

    const hasMinimumProof =
      culpritMatched &&
      matchedEvidenceIds.length >= proof.minimumSupportingEvidenceCount &&
      score >= proof.minimumDeductionScore;

    let verdict: EvaluationResult['verdict'] = 'wrong_culprit';
    if (hasMinimumProof) {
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
      activeCase.characters.find((c) => c.id === activeCase.culpritId)?.name ??
      activeCase.culpritId;

    const result: EvaluationResult = {
      isCorrect: verdict === 'solved',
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
      xpAwarded: verdict === 'solved' ? score * 3 : Math.max(20, Math.round(score * 0.5)),
      feedbackSummary:
        verdict === 'solved'
          ? `Case closed: ${culpritName} was conclusively proven guilty.`
          : culpritMatched
            ? `Correct suspect identified, but crucial proof elements remain unsubstantiated.`
            : `The accusation did not match the canonical ground truth for ${activeCase.title}.`,
      canonicalReveal: {
        culpritId: activeCase.culpritId,
        motiveSummary: activeCase.motive.summary,
        opportunitySummary: activeCase.opportunity.mechanism,
        keyRevealText: activeCase.motive.detailedReasoning,
      },
    };

    set({
      lastEvaluation: result,
      currentPhase: 'resolved',
    });

    return result;
  },

  buildSaveSnapshot: (slotType, slotIndex) => {
    const state = get();
    if (!state.activeCase) {
      throw new Error('Cannot build save snapshot without an active case.');
    }
    return {
      schemaVersion: SAVE_SCHEMA_VERSION,
      saveId: slotType === 'auto' ? `auto_${state.activeCase.caseId}` : `manual_${slotIndex}`,
      slotType,
      slotIndex,
      savedAt: new Date().toISOString(),
      playTimeSeconds: state.playTimeSeconds,
      caseId: state.activeCase.caseId,
      caseTitle: state.activeCase.title,
      caseSeed: state.activeCase.seed,
      mode: state.activeCase.mode,
      difficulty: state.activeCase.difficulty,
      currentPhase: state.currentPhase,
      currentLocationId: state.currentLocationId,
      discoveredEvidenceIds: state.discoveredEvidenceIds,
      inspectedEvidenceIds: state.inspectedEvidenceIds,
      solvedForensicIds: state.solvedForensicIds,
      discoveredFactIds: state.discoveredFactIds,
      unlockedLocationIds: state.unlockedLocationIds,
      unlockedDeductionIds: state.unlockedDeductionIds,
      pinnedEvidenceIds: state.pinnedEvidenceIds,
      characterStates: state.characterStates,
      boardLayout: state.boardLayout,
      notes: state.notes,
      dialogueHistory: state.dialogueHistory,
      accusationDraft: state.accusationDraft,
      caseDefinition: state.activeCase,
      lastEvaluation: state.lastEvaluation,
      timelineProgress: state.timelineProgress,
      timeLimitSeconds: state.timeLimitSeconds,
      hintsUsed: state.hintsUsed,
      unlockedHintTier: state.unlockedHintTier,
    };
  },

  restoreFromSave: (caseDef, save) => {
    set({
      activeCase: caseDef,
      currentPhase:
        save.currentPhase === 'resolved' && !save.lastEvaluation ? 'accusation' : save.currentPhase,
      currentLocationId: save.currentLocationId,
      playTimeSeconds: save.playTimeSeconds,
      discoveredEvidenceIds: save.discoveredEvidenceIds,
      inspectedEvidenceIds: save.inspectedEvidenceIds,
      solvedForensicIds: save.solvedForensicIds,
      discoveredFactIds: save.discoveredFactIds,
      unlockedLocationIds: save.unlockedLocationIds,
      unlockedDeductionIds: save.unlockedDeductionIds,
      pinnedEvidenceIds: save.pinnedEvidenceIds,
      characterStates: save.characterStates,
      boardLayout: save.boardLayout,
      notes: save.notes,
      dialogueHistory: save.dialogueHistory,
      lastEvaluation: save.lastEvaluation ?? null,
      accusationDraft: save.accusationDraft ?? null,
      timelineProgress: save.timelineProgress ?? {
        caseId: caseDef.caseId,
        orderIds: [],
        customClaims: [],
        tagOverrides: {},
        compareIds: [],
      },
      timeLimitSeconds: save.timeLimitSeconds ?? null,
      hintsUsed: save.hintsUsed ?? 0,
      unlockedHintTier: save.unlockedHintTier ?? 0,
    });
  },

  resetGame: () =>
    set({
      activeCase: null,
      currentPhase: 'briefing',
      currentLocationId: '',
      playTimeSeconds: 0,
      discoveredEvidenceIds: [],
      inspectedEvidenceIds: [],
      solvedForensicIds: [],
      discoveredFactIds: [],
      unlockedLocationIds: [],
      unlockedDeductionIds: [],
      pinnedEvidenceIds: [],
      characterStates: {},
      boardLayout: { nodes: [], edges: [] },
      notes: [],
      dialogueHistory: [],
      lastEvaluation: null,
      accusationDraft: null,
      timelineProgress: {
        caseId: null,
        orderIds: [],
        customClaims: [],
        tagOverrides: {},
        compareIds: [],
      },
      timeLimitSeconds: null,
      hintsUsed: 0,
      unlockedHintTier: 0,
    }),
}));
