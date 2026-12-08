import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Columns2,
  Cpu,
  MessageSquare,
  PackageOpen,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  UserRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { audioEngine } from '../audio';
import {
  CharacterAIStateMachine,
  type CharacterRuntimeContext,
  type InterrogationIntent,
} from '../game/characters';
import type { DialogueResponse, EmotionalTone, GroundTruth } from '../game/core/types';
import { findAlibiConflicts } from '../game/deductions';
import { createDialogueProvider, getSuggestedQuestions } from '../game/dialogue';
import { apiClient } from '../services/apiClient';
import { useGameStore } from '../stores/useGameStore';
import { useSettingsStore } from '../stores/useSettingsStore';

export interface InterrogationPanelProps {
  caseDef?: GroundTruth;
  initialSuspectId?: string;
  onDialogueResponse?: (characterId: string, response: DialogueResponse) => void;
  className?: string;
}

type QuestionTopic = 'events' | 'relationships' | 'alibi' | 'clarify';
type AiModeBadge = 'Offline Engine' | 'Groq Enhanced' | 'Fallback Active';

const TOPIC_LABELS: Record<QuestionTopic, string> = {
  events: 'Events',
  relationships: 'Relationships',
  alibi: 'Alibi',
  clarify: 'Clarify',
};

function mapToneToIntent(topic: QuestionTopic): InterrogationIntent {
  switch (topic) {
    case 'relationships':
      return 'relationship_probe';
    case 'alibi':
      return 'timeline_alibi';
    case 'clarify':
      return 'clarify';
    case 'events':
    default:
      return 'open_question';
  }
}

export function InterrogationPanel({
  caseDef: propCase,
  initialSuspectId,
  onDialogueResponse,
  className = '',
}: InterrogationPanelProps): React.ReactElement {
  const storeCase = useGameStore((s) => s.activeCase);
  const discoveredEvidenceIds = useGameStore((s) => s.discoveredEvidenceIds);
  const discoveredFactIds = useGameStore((s) => s.discoveredFactIds);
  const characterStates = useGameStore((s) => s.characterStates);
  const dialogueHistory = useGameStore((s) => s.dialogueHistory);
  const applyDialogueResult = useGameStore((s) => s.applyDialogueResult);
  const aiEnhancementEnabled = useSettingsStore((s) => s.aiEnhancementEnabled);
  const voiceSynthesisEnabled = useSettingsStore((s) => s.voiceSynthesisEnabled);

  const activeCase = propCase ?? storeCase;

  const suspects = useMemo(() => {
    if (!activeCase) return [];
    const flagged = activeCase.characters.filter((c) => c.isSuspect !== false);
    return flagged.length > 0 ? flagged : activeCase.characters;
  }, [activeCase]);

  const [suspectPick, setSuspectPick] = useState<{
    initialProp?: string;
    chosenId: string;
  }>({
    initialProp: initialSuspectId,
    chosenId: initialSuspectId ?? '',
  });
  const [activeTopic, setActiveTopic] = useState<QuestionTopic>('events');
  const [customQuestion, setCustomQuestion] = useState('');
  const [selectedEvidenceId, setSelectedEvidenceId] = useState('');
  const [showCompareAlibis, setShowCompareAlibis] = useState(false);
  const [showAllTranscripts, setShowAllTranscripts] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [speakingEntryId, setSpeakingEntryId] = useState<string | null>(null);
  const [lastIntentMap, setLastIntentMap] = useState<
    Record<string, { intent: InterrogationIntent; repeats: number }>
  >({});
  const [backendAiState, setBackendAiState] = useState<AiModeBadge>('Fallback Active');
  const [lastResponseNote, setLastResponseNote] = useState<string | null>(null);

  // Check backend capabilities asynchronously when AI enhancement is enabled
  useEffect(() => {
    if (!aiEnhancementEnabled) return;
    let cancelled = false;
    void apiClient.getCapabilities().then((caps) => {
      if (cancelled) return;
      setBackendAiState(
        caps.aiAvailable && !caps.offlineFallbackActive ? 'Groq Enhanced' : 'Fallback Active',
      );
    });
    return () => {
      cancelled = true;
    };
  }, [aiEnhancementEnabled]);

  const aiMode: AiModeBadge = aiEnhancementEnabled ? backendAiState : 'Offline Engine';
  const setAiMode = setBackendAiState;

  const effectiveSuspectId =
    suspectPick.initialProp === initialSuspectId ? suspectPick.chosenId : (initialSuspectId ?? '');

  const setSelectedSuspectId = (id: string) => {
    setSuspectPick({ initialProp: initialSuspectId, chosenId: id });
  };

  const activeSuspect =
    suspects.find((s) => s.id === effectiveSuspectId) ??
    suspects.find((s) => s.id === initialSuspectId) ??
    suspects[0] ??
    null;

  const activeRuntimeState = useMemo<CharacterRuntimeContext | null>(() => {
    if (!activeSuspect) return null;
    const saved = characterStates[activeSuspect.id];
    const baseCtx = CharacterAIStateMachine.createInitialContext(activeSuspect);
    if (!saved) return baseCtx;
    const repeatInfo = lastIntentMap[activeSuspect.id];
    return {
      trust: saved.trust,
      stress: saved.stress,
      cooperation: saved.cooperation,
      aiState: CharacterAIStateMachine.mapPrimaryEmotionToAIState(
        (saved.emotionalState as EmotionalTone) === 'breaking'
          ? 'distressed'
          : (saved.emotionalState as typeof activeSuspect.emotionalState.primary) ||
              activeSuspect.emotionalState.primary,
        saved.trust,
        saved.stress,
      ),
      disclosedFactIds: saved.disclosedFactIds,
      interviewCount: saved.interviewCount,
      repeatedTopicCount: repeatInfo?.repeats ?? 0,
      lastIntent: repeatInfo?.intent,
    };
  }, [activeSuspect, characterStates, lastIntentMap]);

  const suggestedQuestions = useMemo(() => {
    if (!activeCase || !activeSuspect) return [];
    const base = getSuggestedQuestions(
      activeCase,
      activeSuspect.id,
      discoveredEvidenceIds,
      activeRuntimeState?.disclosedFactIds ?? [],
    );

    const byTopic = base.filter((q) => q.topic === activeTopic);
    if (byTopic.length > 0) return byTopic;

    // Provide deterministic fallback prompt for any topic tab without spoiling secrets
    return [
      {
        id: `sq-fallback-${activeSuspect.id}-${activeTopic}`,
        label: `Probe ${TOPIC_LABELS[activeTopic]}`,
        question:
          activeTopic === 'relationships'
            ? `How well did you really know ${activeCase.victim.name} and the other people present tonight?`
            : activeTopic === 'alibi'
              ? `Account for every minute between ${activeCase.victim.timeOfDeathWindow.earliest} and ${activeCase.victim.timeOfDeathWindow.latest}.`
              : activeTopic === 'clarify'
                ? `Revisit your opening statement: "${activeSuspect.publicTestimony}"`
                : `What unusual activity did you notice before ${activeCase.incident.discoveryTime}?`,
        intent: mapToneToIntent(activeTopic),
        topic: activeTopic,
      },
    ];
  }, [activeCase, activeSuspect, discoveredEvidenceIds, activeRuntimeState, activeTopic]);

  const discoveredEvidence = useMemo(() => {
    if (!activeCase) return [];
    const discoveredSet = new Set(discoveredEvidenceIds);
    return activeCase.evidence.filter((ev) => discoveredSet.has(ev.id));
  }, [activeCase, discoveredEvidenceIds]);

  const alibiConflicts = useMemo(() => {
    if (!activeCase) return [];
    return findAlibiConflicts(activeCase, discoveredEvidenceIds);
  }, [activeCase, discoveredEvidenceIds]);

  const submitQuestion = useCallback(
    async (questionText: string, intent: InterrogationIntent, presentedIds: string[] = []) => {
      if (!activeCase || !activeSuspect || !activeRuntimeState || isSending) return;
      const cleanQuestion = questionText.trim();
      if (!cleanQuestion) return;

      setIsSending(true);
      setLastResponseNote(null);

      try {
        const provider = createDialogueProvider(aiEnhancementEnabled);
        const turnNumber = activeRuntimeState.interviewCount + 1;
        const response = await provider.respond({
          caseDef: activeCase,
          character: activeSuspect,
          characterState: activeRuntimeState,
          playerQuestion: cleanQuestion,
          intent,
          presentedEvidenceIds: presentedIds,
          discoveredFactIds,
          interviewHistory: dialogueHistory,
          turnNumber,
        });

        if (aiEnhancementEnabled) {
          if (
            (response.provider === 'groq' || response.provider === 'cached') &&
            !response.fallback_used
          ) {
            setAiMode('Groq Enhanced');
          } else {
            setAiMode('Fallback Active');
          }
        } else {
          setAiMode('Offline Engine');
        }

        if (response.warnings && response.warnings.length > 0) {
          setLastResponseNote(response.warnings[0]);
        }

        applyDialogueResult(activeSuspect.id, cleanQuestion, response, presentedIds);

        setLastIntentMap((prev) => {
          const prevEntry = prev[activeSuspect.id];
          return {
            ...prev,
            [activeSuspect.id]: {
              intent,
              repeats: prevEntry?.intent === intent ? prevEntry.repeats + 1 : 0,
            },
          };
        });

        if (intent === 'challenge_contradiction') {
          audioEngine.playSfx('contradiction_sting');
        } else if (response.disclosed_fact_ids.length > 0) {
          audioEngine.playSfx('evidence_discovery');
        } else {
          audioEngine.playSfx('ui_select');
        }

        onDialogueResponse?.(activeSuspect.id, response);
      } finally {
        setIsSending(false);
      }
    },
    [
      activeCase,
      activeSuspect,
      activeRuntimeState,
      isSending,
      aiEnhancementEnabled,
      discoveredFactIds,
      dialogueHistory,
      applyDialogueResult,
      onDialogueResponse,
      setAiMode,
    ],
  );

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customQuestion.trim()) return;
    const text = customQuestion.trim();
    setCustomQuestion('');
    void submitQuestion(
      text,
      selectedEvidenceId ? 'present_evidence' : mapToneToIntent(activeTopic),
      selectedEvidenceId ? [selectedEvidenceId] : [],
    );
  };

  const handlePresentEvidence = () => {
    if (!selectedEvidenceId || !activeCase) return;
    const ev = activeCase.evidence.find((item) => item.id === selectedEvidenceId);
    if (!ev) return;
    void submitQuestion(
      `Look at ${ev.name} (${ev.description}). Explain how this fits your account.`,
      'present_evidence',
      [ev.id],
    );
  };

  const handleChallengeContradiction = () => {
    if (!activeCase || !activeSuspect) return;
    const ev = activeCase.evidence.find((item) => item.id === selectedEvidenceId);
    const testimony = activeCase.testimonies.find((t) => t.characterId === activeSuspect.id);
    const prompt = ev
      ? `Your statement "${testimony?.statement ?? activeSuspect.publicTestimony}" is directly contradicted by ${ev.name}. Explain the discrepancy!`
      : `Your alibi conflicts with established timeline evidence. Account for the discrepancy!`;
    void submitQuestion(prompt, 'challenge_contradiction', ev ? [ev.id] : []);
  };

  const handleToggleSpeak = (entryId: string, text: string, characterId: string) => {
    if (speakingEntryId === entryId) {
      audioEngine.stopSpeaking();
      setSpeakingEntryId(null);
      return;
    }
    const char = activeCase?.characters.find((c) => c.id === characterId);
    audioEngine.speak(text, {
      characterId,
      characterName: char?.name,
      pitch: char?.voicePitch ?? 1.0,
    });
    setSpeakingEntryId(entryId);
  };

  if (!activeCase || !activeSuspect || !activeRuntimeState) {
    return (
      <section className={`noir-panel p-6 text-center text-[#969BA8] ${className}`}>
        Load an active investigation case to begin suspect interrogations.
      </section>
    );
  }

  const savedCharState = characterStates[activeSuspect.id];
  const currentTrust = savedCharState?.trust ?? activeSuspect.initialTrust;
  const currentStress = savedCharState?.stress ?? activeSuspect.stress;
  const currentCoop = savedCharState?.cooperation ?? activeSuspect.cooperation;
  const currentEmotion = savedCharState?.emotionalState ?? activeSuspect.emotionalState.primary;

  const visibleTranscript = dialogueHistory.filter(
    (entry) => showAllTranscripts || entry.characterId === activeSuspect.id,
  );

  return (
    <section
      aria-label="Suspect Interrogation Panel"
      className={`noir-panel flex flex-col gap-4 p-5 ${className}`}
    >
      {/* Header + AI Mode Badge */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252C36] pb-3.5">
        <div className="flex items-center gap-3">
          <MessageSquare size={20} className="text-[#B89B65]" aria-hidden="true" />
          <div>
            <h2 className="font-display text-base font-semibold tracking-wider text-[#E9E3D8]">
              INTERROGATION CHAMBER
            </h2>
            <p className="text-xs text-[#969BA8]">
              Suspects available: {suspects.length} · Transcript lines: {dialogueHistory.length}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="ai-mode-indicator"
            className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono-code text-[11px]"
            style={{
              borderColor:
                aiMode === 'Groq Enhanced'
                  ? '#B89B65'
                  : aiMode === 'Fallback Active'
                    ? '#8F303B'
                    : '#527D87',
              backgroundColor: '#101218',
              color:
                aiMode === 'Groq Enhanced'
                  ? '#D7BE91'
                  : aiMode === 'Fallback Active'
                    ? '#F2A3AC'
                    : '#95C6D1',
            }}
          >
            {aiMode === 'Groq Enhanced' ? (
              <Bot size={13} aria-hidden="true" />
            ) : (
              <Cpu size={13} aria-hidden="true" />
            )}
            {aiMode}
          </span>

          <button
            type="button"
            onClick={() => setShowCompareAlibis((v) => !v)}
            aria-pressed={showCompareAlibis}
            className="inline-flex items-center gap-1.5 rounded border border-[#252C36] bg-[#171D29] px-3 py-1 text-xs text-[#E9E3D8] hover:border-[#B89B65]"
          >
            <Columns2 size={13} aria-hidden="true" /> Compare Alibis
          </button>
        </div>
      </header>

      {/* Suspect Selector Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Suspect selector">
        {suspects.map((suspect) => {
          const selected = suspect.id === activeSuspect.id;
          const st = characterStates[suspect.id];
          return (
            <button
              key={suspect.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setSelectedSuspectId(suspect.id);
                audioEngine.playSfx('ui_select');
              }}
              className={`flex items-center gap-2 rounded-md border px-3 py-2 text-left transition-colors ${
                selected
                  ? 'border-[#B89B65] bg-[#B89B65]/15 text-[#E9E3D8]'
                  : 'border-[#252C36] bg-[#101218] text-[#969BA8] hover:border-[#B89B65]/40 hover:text-[#E9E3D8]'
              }`}
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#B89B65]/50 text-xs font-bold text-[#E9E3D8]"
                style={{ backgroundColor: suspect.outfitPalette.primary }}
                aria-hidden="true"
              >
                {suspect.name
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)}
              </span>
              <div>
                <div className="text-xs font-semibold">{suspect.name}</div>
                <div className="text-[10px] text-[#969BA8]">
                  {suspect.occupation} · {st?.interviewCount ?? 0} turns
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Compare Alibis Drawer */}
      {showCompareAlibis && (
        <div
          aria-label="Compare Alibis Drawer"
          className="rounded-md border border-[#B89B65]/40 bg-[#101218] p-3.5"
        >
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              Alibi Statements & Discovered Conflicts
            </h3>
            {alibiConflicts.length > 0 && (
              <span className="inline-flex items-center gap-1 text-xs text-[#F2A3AC]">
                <ShieldAlert size={13} aria-hidden="true" /> {alibiConflicts.length} Conflict(s)
              </span>
            )}
          </div>
          <div className="grid gap-2.5 md:grid-cols-3">
            {activeCase.testimonies.map((t) => {
              const char = activeCase.characters.find((c) => c.id === t.characterId);
              const loc = activeCase.locations.find((l) => l.id === t.claimedLocationId);
              const hasConflict = alibiConflicts.some((c) => c.testimonyId === t.id);
              return (
                <div
                  key={t.id}
                  className="rounded border p-2.5 text-xs"
                  style={{
                    borderColor: hasConflict ? '#8F303B' : '#252C36',
                    backgroundColor: '#171D29',
                  }}
                >
                  <div className="flex justify-between font-semibold text-[#E9E3D8]">
                    <span>{char?.name ?? t.characterId}</span>
                    <span className="font-mono-code text-[#D7BE91]">
                      {t.claimedTimeWindow.start}–{t.claimedTimeWindow.end}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#527D87]">
                    Claimed Location: {loc?.name ?? t.claimedLocationId}
                  </div>
                  <p className="mt-1 italic text-[#969BA8]">“{t.statement}”</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Two-Column Interrogation Workspace */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Psychological / Narrative State + Evidence Presentation */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-md border border-[#252C36] bg-[#101218] p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#E9E3D8]">{activeSuspect.name}</h3>
                <p className="text-xs text-[#969BA8]">
                  {activeSuspect.occupation} · Age {activeSuspect.age}
                </p>
              </div>
              <span
                data-testid="suspect-emotional-state"
                className="rounded border border-[#B89B65]/50 bg-[#171D29] px-2 py-0.5 font-mono-code text-[11px] uppercase text-[#D7BE91]"
              >
                {currentEmotion}
              </span>
            </div>

            <p className="mt-2 rounded bg-[#171D29]/70 p-2 text-xs italic text-[#E9E3D8]/90">
              “{activeSuspect.publicTestimony}”
            </p>

            {/* Narrative State Gauges */}
            <div className="mt-3 space-y-2">
              {[
                { label: 'Trust', value: currentTrust, color: '#527D87' },
                { label: 'Stress', value: currentStress, color: '#8F303B' },
                { label: 'Cooperation', value: currentCoop, color: '#B89B65' },
              ].map((gauge) => (
                <div key={gauge.label} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#969BA8]">{gauge.label}</span>
                    <span className="font-mono-code text-[#E9E3D8]">{gauge.value}/100</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`${activeSuspect.name} ${gauge.label}`}
                    aria-valuenow={gauge.value}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-1.5 overflow-hidden rounded-full bg-[#171D29]"
                  >
                    <div
                      className="h-full transition-all"
                      style={{ width: `${gauge.value}%`, backgroundColor: gauge.color }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-3 flex items-start gap-1.5 rounded border border-[#252C36] bg-[#0A0B0F] p-2 text-[11px] text-[#969BA8]">
              <AlertTriangle
                size={13}
                className="mt-0.5 shrink-0 text-[#B89B65]"
                aria-hidden="true"
              />
              <span>
                Simulated Narrative State — Behavioral & trust meters reflect fictional
                interrogation pacing, never a real-world lie detector.
              </span>
            </p>
          </div>

          {/* Present Evidence & Challenge Contradiction */}
          <div className="space-y-2.5 rounded-md border border-[#252C36] bg-[#101218] p-3.5">
            <h3 className="inline-flex items-center gap-1.5 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              <PackageOpen size={14} aria-hidden="true" /> Present Exhibit / Challenge
            </h3>

            <select
              value={selectedEvidenceId}
              onChange={(e) => setSelectedEvidenceId(e.target.value)}
              aria-label="Select evidence to present"
              className="w-full rounded border border-[#252C36] bg-[#0A0B0F] px-2.5 py-1.5 text-xs text-[#E9E3D8]"
            >
              <option value="">
                {discoveredEvidence.length === 0
                  ? 'No evidence collected yet'
                  : 'Select discovered evidence...'}
              </option>
              {discoveredEvidence.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name} ({ev.category})
                </option>
              ))}
            </select>

            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handlePresentEvidence}
                disabled={!selectedEvidenceId || isSending}
                className="inline-flex items-center justify-center gap-1.5 rounded border border-[#527D87] bg-[#527D87]/20 px-3 py-1.5 text-xs font-medium text-[#95C6D1] disabled:opacity-40"
              >
                <Sparkles size={13} aria-hidden="true" /> Present Evidence
              </button>
              <button
                type="button"
                onClick={handleChallengeContradiction}
                disabled={isSending}
                className="inline-flex items-center justify-center gap-1.5 rounded border border-[#8F303B] bg-[#8F303B]/25 px-3 py-1.5 text-xs font-semibold text-[#F2A3AC] disabled:opacity-40"
              >
                <Scale size={13} aria-hidden="true" /> Challenge Contradiction
              </button>
            </div>
          </div>
        </div>

        {/* Right: Topic Questions + Custom Prompt + Transcript */}
        <div className="flex flex-col gap-3 lg:col-span-7">
          {/* Topic Tabs & Suggested Questions */}
          <div className="rounded-md border border-[#252C36] bg-[#101218] p-3.5">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Question topics">
              {(Object.keys(TOPIC_LABELS) as QuestionTopic[]).map((topic) => (
                <button
                  key={topic}
                  type="button"
                  role="tab"
                  aria-selected={activeTopic === topic}
                  onClick={() => setActiveTopic(topic)}
                  className={`rounded px-2.5 py-1 text-xs ${
                    activeTopic === topic
                      ? 'bg-[#B89B65]/25 text-[#D7BE91] ring-1 ring-[#B89B65]/50'
                      : 'bg-[#171D29] text-[#969BA8] hover:text-[#E9E3D8]'
                  }`}
                >
                  {TOPIC_LABELS[topic]}
                </button>
              ))}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-2">
              {suggestedQuestions.map((sq) => (
                <button
                  key={sq.id}
                  type="button"
                  disabled={isSending}
                  onClick={() =>
                    void submitQuestion(
                      sq.question,
                      sq.intent,
                      sq.relatedEvidenceId ? [sq.relatedEvidenceId] : [],
                    )
                  }
                  className="rounded border border-[#252C36] bg-[#171D29] px-2.5 py-1.5 text-left text-xs text-[#E9E3D8] hover:border-[#B89B65]/60 disabled:opacity-45"
                >
                  <span className="block font-semibold text-[#D7BE91]">{sq.label}</span>
                  <span className="line-clamp-1 text-[11px] text-[#969BA8]">{sq.question}</span>
                </button>
              ))}
            </div>

            <form onSubmit={handleCustomSubmit} className="mt-3 flex gap-2">
              <input
                type="text"
                value={customQuestion}
                onChange={(e) => setCustomQuestion(e.target.value)}
                placeholder={`Ask ${activeSuspect.name} a direct question...`}
                aria-label="Custom interrogation question"
                maxLength={500}
                className="min-w-0 flex-1 rounded border border-[#252C36] bg-[#0A0B0F] px-3 py-1.5 text-xs text-[#E9E3D8]"
              />
              <button
                type="submit"
                disabled={!customQuestion.trim() || isSending}
                className="inline-flex items-center gap-1.5 rounded border border-[#B89B65] bg-[#B89B65]/20 px-3.5 py-1.5 text-xs font-semibold text-[#D7BE91] disabled:opacity-40"
              >
                <Send size={13} aria-hidden="true" /> Ask
              </button>
            </form>

            {lastResponseNote && (
              <p className="mt-2 text-[11px] text-[#969BA8]">{lastResponseNote}</p>
            )}
          </div>

          {/* Interview Transcript Log */}
          <div className="flex flex-1 flex-col rounded-md border border-[#252C36] bg-[#101218] p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
                Interview Transcript
              </h3>
              <label className="flex items-center gap-1.5 text-[11px] text-[#969BA8]">
                <input
                  type="checkbox"
                  checked={showAllTranscripts}
                  onChange={(e) => setShowAllTranscripts(e.target.checked)}
                />
                Show all suspects
              </label>
            </div>

            <div
              data-testid="interrogation-transcript"
              className="max-h-72 flex-1 space-y-2.5 overflow-y-auto pr-1"
            >
              {visibleTranscript.length === 0 ? (
                <p className="text-xs text-[#969BA8]">
                  No questioning recorded with {activeSuspect.name} yet. Select a topic prompt or
                  present collected evidence.
                </p>
              ) : (
                visibleTranscript.map((entry) => {
                  const char = activeCase.characters.find((c) => c.id === entry.characterId);
                  const isChar = entry.speaker === 'character';
                  const isSpeaking = speakingEntryId === entry.id;
                  return (
                    <div
                      key={entry.id}
                      className={`rounded border p-2.5 text-xs ${
                        isChar
                          ? 'border-[#B89B65]/40 bg-[#171D29]'
                          : 'border-[#252C36] bg-[#0A0B0F]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#D7BE91]">
                          <UserRound size={12} aria-hidden="true" />
                          {isChar ? (char?.name ?? entry.characterId) : 'Detective'}
                        </span>
                        <div className="flex items-center gap-2">
                          {isChar && (
                            <button
                              type="button"
                              onClick={() =>
                                handleToggleSpeak(entry.id, entry.text, entry.characterId)
                              }
                              aria-label={
                                isSpeaking
                                  ? 'Stop voice playback'
                                  : `Play ${char?.name ?? 'suspect'} voice line`
                              }
                              title={
                                voiceSynthesisEnabled
                                  ? 'Read response aloud'
                                  : 'Emit accessibility voice cue (enable Voice Synth in Settings for audio)'
                              }
                              className="inline-flex items-center gap-1 rounded border border-[#252C36] bg-[#101218] px-2 py-0.5 text-[10px] text-[#95C6D1] hover:border-[#527D87]"
                            >
                              {isSpeaking ? (
                                <>
                                  <VolumeX size={11} aria-hidden="true" /> Stop
                                </>
                              ) : (
                                <>
                                  <Volume2 size={11} aria-hidden="true" /> Voice
                                </>
                              )}
                            </button>
                          )}
                          <span className="font-mono-code text-[10px] text-[#969BA8]">
                            {new Date(entry.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>

                      <p className="mt-1 leading-relaxed text-[#E9E3D8]">{entry.text}</p>

                      {entry.presentedEvidenceIds && entry.presentedEvidenceIds.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {entry.presentedEvidenceIds.map((evId) => {
                            const evName =
                              activeCase.evidence.find((e) => e.id === evId)?.name ?? evId;
                            return (
                              <span
                                key={evId}
                                className="rounded bg-[#527D87]/20 px-1.5 py-0.5 text-[10px] text-[#95C6D1]"
                              >
                                Presented: {evName}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {entry.disclosedFactIds && entry.disclosedFactIds.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {entry.disclosedFactIds.map((fid) => (
                            <span
                              key={fid}
                              className="rounded bg-[#B89B65]/20 px-1.5 py-0.5 text-[10px] text-[#D7BE91]"
                            >
                              Fact Logged: {fid}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
