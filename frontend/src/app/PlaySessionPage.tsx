import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FolderOpen, Layers, Play, ShieldAlert } from 'lucide-react';
import { audioEngine, type MusicState } from '../audio';
import { CaseReconstructionCinema, SceneTransitionOverlay } from '../cinematic';
import {
  AccusationOutcomeModal,
  type ReconstructionPreviewStep,
} from '../components/AccusationOutcomeModal';
import { CaseBriefingModal } from '../components/CaseBriefingModal';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { HintDrawer, type ProgressiveHintDisplay } from '../components/HintDrawer';
import { HudOverlay, type InvestigationTab } from '../components/HudOverlay';
import { PauseMenuModal } from '../components/PauseMenuModal';
import { SaveSlotModal } from '../components/SaveSlotModal';
import { getUtcDailySeed } from '../game/core/rng';
import type { EvaluationResult, GroundTruth, SaveGameFile } from '../game/core/types';
import { buildCaseReconstruction } from '../game/deductions';
import { computeProgressiveHint, type HintTier } from '../game/evidence';
import { CHAPTER_1_MIDNIGHT_CALLER } from '../game/generation';
import { resolveCaseFromSave } from '../hooks/resolveCaseFromSave';
import { useAudioSync } from '../hooks/useAudioSync';
import { useAutoSave } from '../hooks/useAutoSave';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { useReducedMotion } from '../hooks/useReducedMotion';
import {
  AccusationWorkbench,
  DetectiveJournal,
  EvidenceBoard,
  EvidenceCollectionDrawer,
  ForensicLab,
  InterrogationPanel,
  TimelineReconstructor,
} from '../investigation';
import { listValidSaves } from '../persistence/db';
import { EvidenceInspector3D, SceneViewport } from '../scenes';
import { apiClient } from '../services/apiClient';
import { useGameStore } from '../stores/useGameStore';
import { useProfileStore } from '../stores/useProfileStore';
import { useSettingsStore } from '../stores/useSettingsStore';

const TIMED_HINT_CAP = 3;

export function PlaySessionPage() {
  const [searchParams] = useSearchParams();
  const activeCase = useGameStore((s) => s.activeCase);
  const startCase = useGameStore((s) => s.startCase);
  const restoreFromSave = useGameStore((s) => s.restoreFromSave);
  const customCasePacks = useProfileStore((s) => s.customCasePacks);

  const [recoveryDone, setRecoveryDone] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  const savedLimit = useGameStore((s) => s.timeLimitSeconds);
  const timedMode = savedLimit !== null || searchParams.get('timed') === '1';
  const parsedLimit = Number(searchParams.get('limit') ?? '900');
  const initialLimit =
    savedLimit ??
    (Number.isFinite(parsedLimit) && parsedLimit >= 60
      ? Math.min(86400, Math.round(parsedLimit))
      : 900);

  useEffect(() => {
    if (activeCase) return undefined;
    let cancelled = false;

    void listValidSaves()
      .then(async (res) => {
        if (cancelled || res.saves.length === 0) return;
        const resolved = await resolveCaseFromSave(res.saves[0]!, customCasePacks);
        if (!cancelled) {
          restoreFromSave(resolved, res.saves[0]!);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setRecoveryError(
            error instanceof Error
              ? error.message
              : 'Local checkpoints are unavailable. You can still start a new case.',
          );
      })
      .finally(() => {
        if (!cancelled) setRecoveryDone(true);
      });

    return () => {
      cancelled = true;
    };
  }, [activeCase, customCasePacks, restoreFromSave]);

  if (!activeCase) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-primary)]">
        <div className="noir-panel-brass max-w-lg w-full p-8 flex flex-col gap-5">
          <p className="font-mono-code text-xs uppercase tracking-[0.2em] text-[var(--accent-primary)]">
            Investigation Session Desk
          </p>
          <h1 className="font-display text-2xl">
            {!recoveryDone ? 'Checking Local Checkpoints…' : 'No Active Case Loaded'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Select a Story Campaign chapter, Daily Mystery, Cold Case, or Procedural Seed from the
            Case Archive—or jump straight into Chapter I.
          </p>
          {recoveryError && (
            <p role="alert" className="text-sm text-[var(--accent-highlight)]">
              {recoveryError}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => startCase(CHAPTER_1_MIDNIGHT_CALLER)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs uppercase tracking-[0.18em] font-semibold bg-[var(--accent-primary)] text-[#0a0b0f] hover:bg-[var(--accent-highlight)] cursor-pointer"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              Start Chapter I
            </button>
            <Link
              to="/cases"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs uppercase tracking-[0.18em] border border-[var(--border-strong)] bg-[var(--bg-secondary)] text-[var(--accent-highlight)] no-underline"
            >
              <FolderOpen className="w-4 h-4" aria-hidden="true" />
              Open Case Archive
            </Link>
            <Link
              to="/menu"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs uppercase tracking-[0.18em] border border-[var(--border-subtle)] text-[var(--text-secondary)] no-underline"
            >
              <Layers className="w-4 h-4" aria-hidden="true" />
              Main Menu
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ActivePlayWorkspace
      key={`${activeCase.caseId}-${timedMode ? initialLimit : 'std'}`}
      activeCase={activeCase}
      timedMode={timedMode}
      initialLimit={initialLimit}
    />
  );
}

interface ActivePlayWorkspaceProps {
  activeCase: GroundTruth;
  timedMode: boolean;
  initialLimit: number;
}

function ActivePlayWorkspace({ activeCase, timedMode, initialLimit }: ActivePlayWorkspaceProps) {
  const navigate = useNavigate();

  const currentPhase = useGameStore((s) => s.currentPhase);
  const currentLocationId = useGameStore((s) => s.currentLocationId);
  const playTimeSeconds = useGameStore((s) => s.playTimeSeconds);
  const discoveredEvidenceIds = useGameStore((s) => s.discoveredEvidenceIds);
  const inspectedEvidenceIds = useGameStore((s) => s.inspectedEvidenceIds);
  const solvedForensicIds = useGameStore((s) => s.solvedForensicIds);
  const discoveredFactIds = useGameStore((s) => s.discoveredFactIds);
  const unlockedLocationIds = useGameStore((s) => s.unlockedLocationIds);
  const unlockedDeductionIds = useGameStore((s) => s.unlockedDeductionIds);
  const characterStates = useGameStore((s) => s.characterStates);
  const lastEvaluation = useGameStore((s) => s.lastEvaluation);

  const startCase = useGameStore((s) => s.startCase);
  const setPhase = useGameStore((s) => s.setPhase);
  const tickPlayTime = useGameStore((s) => s.tickPlayTime);
  const moveToLocation = useGameStore((s) => s.moveToLocation);
  const discoverEvidence = useGameStore((s) => s.discoverEvidence);
  const inspectEvidence = useGameStore((s) => s.inspectEvidence);
  const restoreFromSave = useGameStore((s) => s.restoreFromSave);

  const recordCaseSolved = useProfileStore((s) => s.recordCaseSolved);
  const recordDailyChallenge = useProfileStore((s) => s.recordDailyChallenge);
  const unlockAchievement = useProfileStore((s) => s.unlockAchievement);
  const customCasePacks = useProfileStore((s) => s.customCasePacks);

  const aiEnhancementEnabled = useSettingsStore((s) => s.aiEnhancementEnabled);
  const toggleMute = useSettingsStore((s) => s.toggleMute);
  const { reducedMotion } = useReducedMotion();

  const [activeTab, setActiveTab] = useState<InvestigationTab>(
    currentPhase === 'accusation' ? 'accuse' : 'explore',
  );
  const remainingSeconds = timedMode ? Math.max(0, initialLimit - playTimeSeconds) : null;
  const configureTimeLimit = useGameStore((s) => s.configureTimeLimit);
  useEffect(() => {
    if (timedMode) configureTimeLimit(initialLimit);
  }, [timedMode, initialLimit, configureTimeLimit]);
  const [observationAssist, setObservationAssist] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [savesOpen, setSavesOpen] = useState(false);
  const [hintsOpen, setHintsOpen] = useState(false);
  const unlockedHintTier = useGameStore((s) => s.unlockedHintTier);
  const hintsUsed = useGameStore((s) => s.hintsUsed);
  const unlockNextHint = useGameStore((s) => s.unlockNextHint);
  const [inspectedEvidenceId, setInspectedEvidenceId] = useState<string | null>(null);
  const inspectorDialogRef = useDialogAccessibility(Boolean(inspectedEvidenceId), () =>
    setInspectedEvidenceId(null),
  );
  const [inspectedDetailIds, setInspectedDetailIds] = useState<string[]>([]);
  const [forensicTargetId, setForensicTargetId] = useState<string | undefined>(undefined);
  const [capturedPhotoNotice, setCapturedPhotoNotice] = useState<string | null>(null);
  const [transitionLabel, setTransitionLabel] = useState<string | null>(null);

  const handleNavigateLocation = useCallback(
    (locId: string) => {
      if (locId === currentLocationId) return;
      const moved = moveToLocation(locId);
      if (!moved) return;
      audioEngine.playSfx('footstep_wood');
      const targetLoc = activeCase.locations.find((l) => l.id === locId);
      if (targetLoc && !reducedMotion) {
        setTransitionLabel(targetLoc.name);
      }
    },
    [activeCase.locations, currentLocationId, moveToLocation, reducedMotion],
  );

  const healthQuery = useQuery({
    queryKey: ['play-backend-health'],
    queryFn: () => apiClient.checkHealth(),
    enabled: aiEnhancementEnabled,
    staleTime: 30_000,
    retry: false,
  });
  const backendOnline = healthQuery.data?.online ?? false;

  const derivedMusicState: MusicState = useMemo(() => {
    if (currentPhase === 'resolved' && lastEvaluation) {
      return lastEvaluation.isCorrect ? 'resolution_success' : 'resolution_failure';
    }
    if (activeTab === 'accuse') return 'accusation';
    if (activeTab === 'interrogate') return 'interrogation';
    return 'exploration';
  }, [currentPhase, lastEvaluation, activeTab]);

  useAudioSync({
    musicState: derivedMusicState,
    paused: pauseOpen || savesOpen,
    officeAmbience: Boolean(activeCase),
  });

  const { lastSavedAt, saveError, triggerAutoSave } = useAutoSave(Boolean(activeCase));

  // Session play-time & optional Timed Mode countdown
  useEffect(() => {
    if (
      !activeCase ||
      currentPhase === 'briefing' ||
      currentPhase === 'resolved' ||
      pauseOpen ||
      savesOpen ||
      Boolean(inspectedEvidenceId)
    ) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      if (!document.hidden) tickPlayTime(1);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeCase, currentPhase, pauseOpen, savesOpen, inspectedEvidenceId, tickPlayTime]);

  const handleSelectTab = useCallback(
    (tab: InvestigationTab) => {
      if (currentPhase === 'resolved') return;
      setActiveTab(tab);
      if (tab !== 'explore') setPhotoMode(false);
      if (tab === 'interrogate') setPhase('interrogation');
      else if (tab === 'board' || tab === 'timeline') setPhase('deduction');
      else if (tab === 'accuse') setPhase('accusation');
      else setPhase('investigation');
    },
    [currentPhase, setPhase],
  );

  const shortcutHandlers = useMemo(
    () => ({
      Escape: () => {
        if (inspectedEvidenceId) {
          setInspectedEvidenceId(null);
          return;
        }
        if (hintsOpen) {
          setHintsOpen(false);
          return;
        }
        if (savesOpen) {
          setSavesOpen(false);
          return;
        }
        if (photoMode) {
          setPhotoMode(false);
          return;
        }
        setPauseOpen((v) => !v);
      },
      '1': () => handleSelectTab('explore'),
      '2': () => handleSelectTab('interrogate'),
      '3': () => handleSelectTab('board'),
      '4': () => handleSelectTab('timeline'),
      '5': () => handleSelectTab('forensics'),
      '6': () => handleSelectTab('journal'),
      '7': () => handleSelectTab('accuse'),
      h: () => setHintsOpen((v) => !v),
      o: () => setObservationAssist((v) => !v),
      p: () => setPhotoMode((v) => !v),
      m: () => toggleMute(),
    }),
    [inspectedEvidenceId, hintsOpen, savesOpen, photoMode, handleSelectTab, toggleMute],
  );

  useKeyboardShortcuts(
    shortcutHandlers,
    Boolean(activeCase) && currentPhase !== 'briefing' && currentPhase !== 'resolved',
  );

  const computedHints: ProgressiveHintDisplay[] = useMemo(() => {
    if (!activeCase || unlockedHintTier <= 0) return [];
    const snapshot = {
      currentLocationId,
      discoveredEvidenceIds,
      inspectedEvidenceIds,
      solvedForensicIds,
      discoveredFactIds,
      unlockedLocationIds,
      unlockedDeductionIds,
      characterStates,
    };

    const list: ProgressiveHintDisplay[] = [];
    for (let t = 1; t <= Math.min(5, unlockedHintTier); t += 1) {
      const tier = t as HintTier;
      const hint = computeProgressiveHint(activeCase, snapshot, tier);
      list.push({
        tier,
        title: `Tier ${tier} · ${hint.tierLabel}`,
        hintText: hint.message,
        category: hint.targetType,
      });
    }
    return list;
  }, [
    activeCase,
    unlockedHintTier,
    currentLocationId,
    discoveredEvidenceIds,
    inspectedEvidenceIds,
    solvedForensicIds,
    discoveredFactIds,
    unlockedLocationIds,
    unlockedDeductionIds,
    characterStates,
  ]);

  const handleUnlockNextHint = () => {
    const cap = timedMode ? TIMED_HINT_CAP : null;
    if (cap !== null && hintsUsed >= cap) return;
    if (unlockedHintTier >= 5) return;
    unlockNextHint(cap);
  };

  const handleLoadSave = async (save: SaveGameFile) => {
    const resolved = await resolveCaseFromSave(save, customCasePacks);
    restoreFromSave(resolved, save);
  };

  const handleAccusationSubmitted = async (result: EvaluationResult) => {
    if (!activeCase) return;

    await recordCaseSolved({
      id: `comp_${activeCase.caseId}_${Date.now()}`,
      caseId: activeCase.caseId,
      caseTitle: activeCase.title,
      mode: activeCase.mode,
      difficulty: activeCase.difficulty,
      completedAt: new Date().toISOString(),
      score: result.score,
      grade: result.grade,
      playTimeSeconds,
      culpritMatched: result.culpritMatched,
    });

    if (result.isCorrect) {
      unlockAchievement('first_case_solved', 'First Case Closed');
    }
    if (result.grade === 'S') {
      unlockAchievement('grade_s_verdict', 'Paradox Precision (Grade S)');
    }

    if (activeCase.mode === 'daily') {
      const dailyInfo = getUtcDailySeed();
      await recordDailyChallenge({
        dateKey: dailyInfo.dateKey,
        seedString: dailyInfo.seedString,
        caseId: activeCase.caseId,
        completed: result.isCorrect,
        score: result.score,
        grade: result.grade,
        completedAt: new Date().toISOString(),
      });
      const updatedStreak = useProfileStore.getState().currentStreak;
      if (updatedStreak >= 3) {
        unlockAchievement('daily_streak_3', 'Midnight Regular');
      }
    }
  };

  const currentLocation =
    activeCase.locations.find((l) => l.id === currentLocationId) ?? activeCase.locations[0] ?? null;

  const inspectedEvidenceObj = inspectedEvidenceId
    ? (activeCase.evidence.find((e) => e.id === inspectedEvidenceId) ?? null)
    : null;

  const reconstruction =
    currentPhase === 'resolved' && lastEvaluation
      ? buildCaseReconstruction(activeCase, lastEvaluation)
      : null;

  const reconstructionPreviewSteps: ReconstructionPreviewStep[] = reconstruction
    ? reconstruction.beats.map((b) => ({
        timestamp: b.timestamp,
        title: b.title,
        narrative: b.narrative,
        locationName: b.locationName,
        participants: b.involvedCharacterNames,
      }))
    : [];

  const autoSaveStatusText = saveError
    ? `Save warning: ${saveError}`
    : lastSavedAt
      ? `Auto-saved ${new Date(lastSavedAt).toLocaleTimeString()}`
      : null;

  const timeExpired = timedMode && remainingSeconds === 0 && currentPhase !== 'resolved';

  return (
    <div className="play-session relative min-h-screen flex flex-col bg-[#07080b] text-[var(--text-primary)]">
      {/* Case Briefing Overlay */}
      {currentPhase === 'briefing' && (
        <CaseBriefingModal
          caseDef={activeCase}
          timedMode={timedMode}
          timeLimitSeconds={timedMode ? initialLimit : null}
          onStartInvestigation={() => {
            audioEngine.playSfx('ui_select', { suppressSubtitle: true });
            setPhase('investigation');
          }}
        />
      )}

      {/* Minimal Non-Obstructive Gameplay HUD */}
      <HudOverlay
        caseDef={activeCase}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onNavigateLocation={handleNavigateLocation}
        timedMode={timedMode}
        remainingSeconds={remainingSeconds}
        observationAssist={observationAssist}
        onToggleObservationAssist={() => setObservationAssist((v) => !v)}
        photoMode={photoMode}
        onTogglePhotoMode={() => setPhotoMode((v) => !v)}
        onCapturePhoto={() =>
          document.querySelector<HTMLButtonElement>('[data-scene-capture]')?.click()
        }
        onOpenHints={() => setHintsOpen(true)}
        onOpenPause={() => setPauseOpen(true)}
        onOpenSaves={() => setSavesOpen(true)}
        aiEnhancedActive={aiEnhancementEnabled}
        backendOnline={backendOnline}
        hintsUsed={hintsUsed}
        maxHints={timedMode ? TIMED_HINT_CAP : null}
        autoSaveStatus={autoSaveStatusText}
      />

      {/* Timed Mode Expiration Banner */}
      {timeExpired && (
        <div
          role="alert"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-30 bg-[#1a0d11]/95 border border-[var(--accent-danger)] px-5 py-2.5 flex items-center gap-3 text-xs"
        >
          <ShieldAlert
            className="w-4 h-4 text-[var(--accent-danger)] shrink-0"
            aria-hidden="true"
          />
          <span>Clock expired! Proceed to the Accuse Workbench to lock in your final verdict.</span>
          <button
            type="button"
            onClick={() => handleSelectTab('accuse')}
            className="px-2.5 py-1 bg-[var(--accent-danger)] text-white font-semibold cursor-pointer"
          >
            Go to Accuse
          </button>
        </div>
      )}

      {capturedPhotoNotice && (
        <div
          role="status"
          className="fixed top-20 right-6 z-30 px-4 py-2 bg-[#101218]/92 border border-[var(--accent-highlight)] text-xs text-[var(--accent-highlight)]"
        >
          {capturedPhotoNotice}
        </div>
      )}

      {/* Main Investigation Workspace */}
      <main
        id="main-content"
        className="play-workspace flex-1 px-4 max-w-7xl w-full mx-auto flex flex-col gap-4"
      >
        {saveError && (
          <p
            role="alert"
            className="border border-[var(--border-strong)] p-3 text-sm text-[var(--accent-highlight)]"
          >
            Progress is still available in this session. Local save failed: {saveError}
          </p>
        )}
        {activeTab === 'explore' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-[540px]">
            <div
              className={photoMode ? 'lg:col-span-12 min-h-[600px]' : 'lg:col-span-8 min-h-[520px]'}
            >
              <ErrorBoundary compact fallbackTitle="3D Scene Fallback Active">
                <SceneViewport
                  activeCase={activeCase}
                  location={currentLocation}
                  observationAssist={observationAssist}
                  paused={
                    pauseOpen ||
                    savesOpen ||
                    currentPhase === 'briefing' ||
                    Boolean(inspectedEvidenceObj)
                  }
                  photoMode={photoMode}
                  onTogglePhotoMode={() => setPhotoMode((v) => !v)}
                  onCapturePhoto={(dataUrl) => {
                    if (dataUrl) {
                      const link = document.createElement('a');
                      link.href = dataUrl;
                      link.download = `paradox-${currentLocationId}.png`;
                      link.click();
                      setCapturedPhotoNotice('Scene photograph saved.');
                    } else {
                      setCapturedPhotoNotice('Capture is unavailable for this scene.');
                    }
                    window.setTimeout(() => setCapturedPhotoNotice(null), 3000);
                  }}
                  onNavigateLocation={handleNavigateLocation}
                  onInspectEvidence={(evidenceId) => {
                    discoverEvidence(evidenceId);
                    audioEngine.triggerEvidenceDiscovery();
                    setInspectedEvidenceId(evidenceId);
                  }}
                  className="h-full min-h-[520px] border border-[var(--border-subtle)]"
                />
              </ErrorBoundary>
            </div>

            {!photoMode && (
              <div className="lg:col-span-4">
                <EvidenceCollectionDrawer
                  caseDef={activeCase}
                  onInspect3D={(evidenceId) => setInspectedEvidenceId(evidenceId)}
                  onOpenForensicLab={(evidenceId) => {
                    setForensicTargetId(evidenceId);
                    handleSelectTab('forensics');
                  }}
                  className="h-full max-h-[620px] overflow-y-auto"
                />
              </div>
            )}
          </div>
        )}

        {activeTab === 'interrogate' && (
          <InterrogationPanel
            caseDef={activeCase}
            onDialogueResponse={(_charId, response) => {
              if (
                response.disclosed_fact_ids.length > 0 ||
                response.emotional_tone === 'breaking'
              ) {
                audioEngine.triggerContradiction();
              }
            }}
          />
        )}

        {activeTab === 'board' && (
          <EvidenceBoard
            caseDef={activeCase}
            onInspectEvidence={(evidenceId) => setInspectedEvidenceId(evidenceId)}
          />
        )}

        {activeTab === 'timeline' && <TimelineReconstructor caseDef={activeCase} />}

        {activeTab === 'forensics' && (
          <ForensicLab
            caseDef={activeCase}
            initialEvidenceId={forensicTargetId}
            onPuzzleCompleted={() => {
              audioEngine.triggerEvidenceDiscovery();
            }}
          />
        )}

        {activeTab === 'journal' && <DetectiveJournal caseDef={activeCase} />}

        {activeTab === 'accuse' && (
          <AccusationWorkbench
            caseDef={activeCase}
            onSubmitted={(result) => {
              void handleAccusationSubmitted(result);
            }}
          />
        )}
      </main>

      {/* 3D Evidence Inspector Modal */}
      {inspectedEvidenceObj && (
        <div
          ref={inspectorDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={`Inspecting ${inspectedEvidenceObj.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/82 backdrop-blur-sm"
        >
          <div className="max-w-4xl w-full max-h-[90vh] overflow-y-auto relative">
            <ErrorBoundary compact fallbackTitle="3D Evidence Inspector Fallback">
              <EvidenceInspector3D
                evidence={inspectedEvidenceObj}
                inspectedDetailIds={inspectedDetailIds}
                isCollected={discoveredEvidenceIds.includes(inspectedEvidenceObj.id)}
                onInspectDetail={(detail) => {
                  setInspectedDetailIds((prev) =>
                    prev.includes(detail.id) ? prev : [...prev, detail.id],
                  );
                  inspectEvidence(inspectedEvidenceObj.id, detail.revealsFactIds);
                  audioEngine.playSfx('paper_rustle');
                }}
                onCollect={(ev) => {
                  discoverEvidence(ev.id);
                  inspectEvidence(ev.id);
                  audioEngine.triggerEvidenceDiscovery();
                }}
                onClose={() => setInspectedEvidenceId(null)}
              />
            </ErrorBoundary>
          </div>
        </div>
      )}

      {/* Progressive 5-Tier Hints Drawer */}
      <HintDrawer
        open={hintsOpen}
        onClose={() => setHintsOpen(false)}
        unlockedTier={unlockedHintTier}
        hints={computedHints}
        onUnlockNextTier={handleUnlockNextHint}
        hintsUsed={hintsUsed}
        maxHints={timedMode ? TIMED_HINT_CAP : null}
      />

      {/* Save Slot Modal */}
      <SaveSlotModal
        open={savesOpen}
        onClose={() => setSavesOpen(false)}
        canSaveCurrent
        onLoadSave={handleLoadSave}
      />

      {/* Pause Menu Modal */}
      <PauseMenuModal
        onSelectTool={handleSelectTab}
        open={pauseOpen}
        onClose={() => setPauseOpen(false)}
        aiEnhancedActive={aiEnhancementEnabled}
        backendOnline={backendOnline}
        onLoadSave={handleLoadSave}
        onReturnToArchive={() => {
          void triggerAutoSave().then(() => navigate('/cases'));
        }}
        onReturnToMenu={() => {
          void triggerAutoSave().then(() => navigate('/menu'));
        }}
      />

      {/* Doorway Location Transition Overlay */}
      <SceneTransitionOverlay
        active={Boolean(transitionLabel)}
        label={transitionLabel ?? ''}
        kind="doorway"
        reducedMotion={reducedMotion}
        durationMs={480}
        onComplete={() => setTransitionLabel(null)}
        onSkip={() => setTransitionLabel(null)}
      />

      {/* Conclusion & Multi-Ending Reconstruction Modal */}
      {currentPhase === 'resolved' && lastEvaluation && (
        <AccusationOutcomeModal
          open
          caseDef={activeCase}
          evaluation={lastEvaluation}
          playTimeSeconds={playTimeSeconds}
          discoveredEvidenceCount={discoveredEvidenceIds.length}
          reconstructionSummary={
            reconstruction
              ? {
                  title: reconstruction.headline,
                  epilogue: reconstruction.epilogueText,
                  steps: reconstructionPreviewSteps,
                }
              : undefined
          }
          reconstructionCinema={
            <CaseReconstructionCinema
              caseDef={activeCase}
              evaluation={lastEvaluation}
              reducedMotion={reducedMotion}
            />
          }
          onReplay={() => {
            startCase(activeCase, timedMode ? initialLimit : undefined);
            setActiveTab('explore');
            setPhase('investigation');
          }}
          onReturnToArchive={() => {
            void triggerAutoSave().then(() => navigate('/cases'));
          }}
          onReturnToMenu={() => {
            void triggerAutoSave().then(() => navigate('/menu'));
          }}
        />
      )}
    </div>
  );
}
