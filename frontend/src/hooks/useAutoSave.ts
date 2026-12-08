import { useCallback, useEffect, useRef, useState } from 'react';
import { saveAutoSave } from '../persistence/db';
import { useGameStore } from '../stores/useGameStore';

export interface AutoSaveState {
  lastSavedAt: string | null;
  isSaving: boolean;
  saveError: string | null;
  triggerAutoSave: () => Promise<void>;
}

/**
 * Automatically persists progress to IndexedDB auto-save whenever key case
 * milestones change (debounced) and on a 30-second interval during active play.
 */
export function useAutoSave(enabled = true, intervalMs = 30_000): AutoSaveState {
  const activeCase = useGameStore((s) => s.activeCase);
  const currentPhase = useGameStore((s) => s.currentPhase);
  const currentLocationId = useGameStore((s) => s.currentLocationId);
  const discoveredCount = useGameStore((s) => s.discoveredEvidenceIds.length);
  const inspectedCount = useGameStore((s) => s.inspectedEvidenceIds.length);
  const solvedForensicCount = useGameStore((s) => s.solvedForensicIds.length);
  const discoveredFactsCount = useGameStore((s) => s.discoveredFactIds.length);
  const unlockedDeductionsCount = useGameStore((s) => s.unlockedDeductionIds.length);
  const notes = useGameStore((s) => s.notes);
  const timelineProgress = useGameStore((s) => s.timelineProgress);
  const accusationDraft = useGameStore((s) => s.accusationDraft);
  const hintsUsed = useGameStore((s) => s.hintsUsed);
  const dialogueCount = useGameStore((s) => s.dialogueHistory.length);
  const boardLayout = useGameStore((s) => s.boardLayout);

  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const triggerAutoSave = useCallback(async () => {
    const state = useGameStore.getState();
    if (!state.activeCase || !enabled) return;

    if (mountedRef.current) {
      setIsSaving(true);
      setSaveError(null);
    }

    try {
      const snapshot = state.buildSaveSnapshot('auto', 0);
      await saveAutoSave(snapshot);
      if (mountedRef.current) {
        setLastSavedAt(snapshot.savedAt);
      }
    } catch (err) {
      if (mountedRef.current) {
        const message = err instanceof Error ? err.message : 'Auto-save failed.';
        setSaveError(message);
      }
    } finally {
      if (mountedRef.current) {
        setIsSaving(false);
      }
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !activeCase || currentPhase === 'briefing') return undefined;
    const debounceId = window.setTimeout(
      () => {
        void triggerAutoSave();
      },
      currentPhase === 'resolved' ? 0 : 900,
    );
    return () => window.clearTimeout(debounceId);
  }, [
    enabled,
    activeCase,
    currentPhase,
    currentLocationId,
    discoveredCount,
    inspectedCount,
    solvedForensicCount,
    discoveredFactsCount,
    unlockedDeductionsCount,
    notes,
    timelineProgress,
    accusationDraft,
    hintsUsed,
    dialogueCount,
    boardLayout,
    triggerAutoSave,
  ]);

  useEffect(() => {
    if (!enabled || !activeCase || currentPhase === 'resolved') return undefined;
    const intervalId = window.setInterval(() => {
      void triggerAutoSave();
    }, intervalMs);
    return () => window.clearInterval(intervalId);
  }, [enabled, activeCase, currentPhase, intervalMs, triggerAutoSave]);

  return {
    lastSavedAt,
    isSaving,
    saveError,
    triggerAutoSave,
  };
}
