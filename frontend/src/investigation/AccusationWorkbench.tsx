import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Gavel, Scale, ShieldAlert, Sparkles } from 'lucide-react';
import { audioEngine } from '../audio';
import { AccusationSubmissionSchema } from '../game/core/schemas';
import type {
  AccusationSubmission,
  EvaluationResult,
  GroundTruth,
  Motive,
} from '../game/core/types';
import { useGameStore } from '../stores/useGameStore';
import { deterministicHash, getSafeEventLabel } from './types';

export interface AccusationWorkbenchProps {
  caseDef?: GroundTruth;
  onSubmitted?: (result: EvaluationResult, submission: AccusationSubmission) => void;
  className?: string;
}

interface MotiveOption {
  id: string;
  category: Motive['category'];
  summary: string;
}

const DISTRACTOR_MOTIVE_TEMPLATES: Record<Motive['category'], string> = {
  financial: 'Eliminating a witness to an impending private debt or illicit transfer.',
  blackmail: 'Silencing leverage over a concealed professional or personal transgression.',
  revenge: 'Retaliating for a past betrayal or reputational ruin.',
  coverup: 'Preventing discovery of falsified records or concealed misconduct.',
  inheritance: 'Securing estate control or accelerated legacy distribution.',
  professional: 'Protecting career standing ahead of an official inquiry.',
  ideological: 'Blocking disclosure of contested institutional archives.',
};

function buildPlausibleMotiveOptions(caseDef: GroundTruth): MotiveOption[] {
  const realOption: MotiveOption = {
    id: caseDef.motive.id,
    category: caseDef.motive.category,
    summary: caseDef.motive.summary,
  };

  const distractorCategories = (
    Object.keys(DISTRACTOR_MOTIVE_TEMPLATES) as Motive['category'][]
  ).filter((cat) => cat !== caseDef.motive.category);

  const seed = deterministicHash(caseDef.caseId);
  const picked: MotiveOption[] = [realOption];

  for (let i = 0; i < 3 && i < distractorCategories.length; i++) {
    const idx = (seed + i * 2) % distractorCategories.length;
    const cat = distractorCategories.splice(idx, 1)[0];
    picked.push({
      id: `mot_hypothesis_${cat}`,
      category: cat,
      summary: DISTRACTOR_MOTIVE_TEMPLATES[cat],
    });
  }

  // Deterministic sort by hashed id so real motive isn't pinned at index 0
  return picked.sort(
    (a, b) =>
      deterministicHash(`${caseDef.caseId}:${a.id}`) -
      deterministicHash(`${caseDef.caseId}:${b.id}`),
  );
}

export function AccusationWorkbench({
  caseDef: propCase,
  onSubmitted,
  className = '',
}: AccusationWorkbenchProps): React.ReactElement {
  const storeCase = useGameStore((s) => s.activeCase);
  const discoveredEvidenceIds = useGameStore((s) => s.discoveredEvidenceIds);
  const unlockedDeductionIds = useGameStore((s) => s.unlockedDeductionIds);
  const lastEvaluation = useGameStore((s) => s.lastEvaluation);
  const evaluateAccusation = useGameStore((s) => s.evaluateAccusation);

  const activeCase = propCase ?? storeCase;
  const draft = useGameStore((s) => s.accusationDraft);
  const updateDraft = useGameStore((s) => s.updateAccusationDraft);

  const culpritId = draft?.culpritId ?? '';
  const motiveId = draft?.motiveId ?? '';
  const opportunityEventId = draft?.opportunityEventId ?? '';
  const supportingEvidenceIds = draft?.supportingEvidenceIds ?? [];
  const contradictoryTestimonyIds = draft?.contradictoryTestimonyIds ?? [];
  const keyEventIds = draft?.keyEventIds ?? [];
  const explanation = draft?.explanation ?? '';
  const updateField = <K extends keyof AccusationSubmission>(
    field: K,
    value: AccusationSubmission[K],
  ) => {
    updateDraft({ ...useGameStore.getState().accusationDraft, [field]: value });
  };
  const [validationError, setValidationError] = useState<string | null>(null);

  const motiveOptions = useMemo(
    () => (activeCase ? buildPlausibleMotiveOptions(activeCase) : []),
    [activeCase],
  );

  const suspects = useMemo(() => {
    if (!activeCase) return [];
    const list = activeCase.characters.filter((c) => c.isSuspect !== false);
    return list.length > 0 ? list : activeCase.characters;
  }, [activeCase]);

  const discoveredEvidence = useMemo(() => {
    if (!activeCase) return [];
    const set = new Set(discoveredEvidenceIds);
    return activeCase.evidence.filter((e) => set.has(e.id));
  }, [activeCase, discoveredEvidenceIds]);

  const timelineOptions = useMemo(() => {
    if (!activeCase) return [];
    return [...activeCase.canonicalTimeline]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((evt) => ({
        id: evt.id,
        label: getSafeEventLabel(activeCase, evt, { allowHiddenWindowTitle: true }),
      }));
  }, [activeCase]);

  if (!activeCase) {
    return (
      <section className={`noir-panel p-6 text-center text-[#969BA8] ${className}`}>
        Load an active investigation case to prepare a formal accusation.
      </section>
    );
  }

  const toggleId = (
    list: string[],
    field: 'supportingEvidenceIds' | 'contradictoryTestimonyIds' | 'keyEventIds',
    id: string,
  ) => {
    updateField(field, list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
    setValidationError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const payload: AccusationSubmission = {
      caseId: activeCase.caseId,
      culpritId,
      motiveId,
      opportunityEventId,
      supportingEvidenceIds,
      contradictoryTestimonyIds,
      keyEventIds,
      explanation: explanation.trim(),
    };

    const parsed = AccusationSubmissionSchema.safeParse(payload);
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ||
          'Complete culprit, motive, opportunity window, at least 1 supporting exhibit, and a 10+ character case explanation.',
      );
      return;
    }

    const result = evaluateAccusation(parsed.data);
    audioEngine.setMusicState(result.isCorrect ? 'resolution_success' : 'resolution_failure');
    audioEngine.playSfx(result.isCorrect ? 'evidence_discovery' : 'contradiction_sting');
    onSubmitted?.(result, parsed.data);
  };

  const unlockedDeductions = activeCase.decisiveDeductions.filter((d) =>
    unlockedDeductionIds.includes(d.id),
  );

  return (
    <section
      aria-label="Formal Accusation Workbench"
      className={`noir-panel-brass flex min-w-0 w-full flex-col gap-5 p-5 ${className}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252C36] pb-3.5">
        <div className="flex items-center gap-3">
          <Gavel size={20} className="text-[#B89B65]" aria-hidden="true" />
          <div>
            <h2 className="font-display text-base font-semibold tracking-wider text-[#E9E3D8]">
              ACCUSATION WORKBENCH
            </h2>
            <p className="text-xs text-[#969BA8]">
              Construct a complete evidentiary chain: Culprit, Motive, Opportunity, Evidence,
              Contradictions & Key Events.
            </p>
          </div>
        </div>

        <span className="font-mono-code rounded border border-[#252C36] bg-[#101218] px-2.5 py-1 text-xs text-[#D7BE91]">
          {unlockedDeductions.length}/{activeCase.decisiveDeductions.length} Deductions Ready
        </span>
      </header>

      {unlockedDeductions.length > 0 && (
        <div className="rounded border border-[#527D87]/40 bg-[#527D87]/10 p-3 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-[#95C6D1]">
            <Sparkles size={13} aria-hidden="true" /> Unlocked Case Deductions:
          </span>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[#E9E3D8]/90">
            {unlockedDeductions.map((d) => (
              <li key={d.id}>
                <strong>{d.title}:</strong> {d.conclusion}
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={handleSubmit} className="min-w-0 space-y-5">
        {/* Step 1-3: Primary Culprit, Motive, Opportunity Window */}
        <div className="grid min-w-0 gap-4 md:grid-cols-3">
          <label className="flex min-w-0 flex-col gap-1.5 text-xs">
            <span className="font-mono-code uppercase tracking-wider text-[#D7BE91]">
              1. Primary Culprit
            </span>
            <select
              value={culpritId}
              onChange={(e) => {
                updateField('culpritId', e.target.value);
                setValidationError(null);
              }}
              aria-label="Select accused culprit"
              className="w-full min-w-0 max-w-full rounded border border-[#252C36] bg-[#0A0B0F] px-3 py-2 text-xs text-[#E9E3D8]"
            >
              <option value="">Select suspect...</option>
              {suspects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.occupation})
                </option>
              ))}
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5 text-xs">
            <span className="font-mono-code uppercase tracking-wider text-[#D7BE91]">
              2. Motive Hypothesis
            </span>
            <select
              value={motiveId}
              onChange={(e) => {
                updateField('motiveId', e.target.value);
                setValidationError(null);
              }}
              aria-label="Select motive"
              className="w-full min-w-0 max-w-full rounded border border-[#252C36] bg-[#0A0B0F] px-3 py-2 text-xs text-[#E9E3D8]"
            >
              <option value="">Select motive...</option>
              {motiveOptions.map((mot) => (
                <option key={mot.id} value={mot.id}>
                  [{mot.category.toUpperCase()}] {mot.summary}
                </option>
              ))}
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5 text-xs">
            <span className="font-mono-code uppercase tracking-wider text-[#D7BE91]">
              3. Opportunity Window
            </span>
            <select
              value={opportunityEventId}
              onChange={(e) => {
                updateField('opportunityEventId', e.target.value);
                setValidationError(null);
              }}
              aria-label="Select opportunity event"
              className="w-full min-w-0 max-w-full rounded border border-[#252C36] bg-[#0A0B0F] px-3 py-2 text-xs text-[#E9E3D8]"
            >
              <option value="">Select incident window...</option>
              {timelineOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Step 4: Supporting Evidence */}
        <fieldset className="min-w-0 rounded-md border border-[#252C36] bg-[#101218] p-3.5">
          <legend className="px-1 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
            4. Supporting Evidence ({supportingEvidenceIds.length} selected)
          </legend>
          {discoveredEvidence.length === 0 ? (
            <p className="text-xs text-[#969BA8]">
              No evidence collected yet. Discover clues before submitting an accusation.
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {discoveredEvidence.map((ev) => {
                const checked = supportingEvidenceIds.includes(ev.id);
                return (
                  <label
                    key={ev.id}
                    className={`flex cursor-pointer items-start gap-2 rounded border p-2.5 text-xs ${
                      checked
                        ? 'border-[#B89B65] bg-[#B89B65]/15 text-[#E9E3D8]'
                        : 'border-[#252C36] bg-[#171D29] text-[#969BA8]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        toggleId(supportingEvidenceIds, 'supportingEvidenceIds', ev.id)
                      }
                      className="mt-0.5 accent-[#B89B65]"
                    />
                    <span>
                      <strong className="block text-[#E9E3D8]">{ev.name}</strong>
                      <span className="line-clamp-1 text-[11px]">{ev.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </fieldset>

        {/* Step 5 & 6: Contradictory Testimonies & Key Timeline Events */}
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          <fieldset className="min-w-0 rounded-md border border-[#252C36] bg-[#101218] p-3.5">
            <legend className="px-1 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              5. Contradictory Testimonies ({contradictoryTestimonyIds.length})
            </legend>
            <div className="space-y-2">
              {activeCase.testimonies.map((t) => {
                const charName =
                  activeCase.characters.find((c) => c.id === t.characterId)?.name ?? t.characterId;
                const checked = contradictoryTestimonyIds.includes(t.id);
                return (
                  <label
                    key={t.id}
                    className={`flex cursor-pointer items-start gap-2 rounded border p-2 text-xs ${
                      checked
                        ? 'border-[#8F303B] bg-[#8F303B]/20 text-[#E9E3D8]'
                        : 'border-[#252C36] bg-[#171D29] text-[#969BA8]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        toggleId(contradictoryTestimonyIds, 'contradictoryTestimonyIds', t.id)
                      }
                      className="mt-0.5 accent-[#8F303B]"
                    />
                    <span>
                      <strong className="text-[#E9E3D8]">{charName}</strong> (
                      {t.claimedTimeWindow.start}–{t.claimedTimeWindow.end}): “{t.statement}”
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="min-w-0 rounded-md border border-[#252C36] bg-[#101218] p-3.5">
            <legend className="px-1 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              6. Key Timeline Events ({keyEventIds.length})
            </legend>
            <div className="space-y-2">
              {timelineOptions.map((opt) => {
                const checked = keyEventIds.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    className={`flex cursor-pointer items-center gap-2 rounded border p-2 text-xs ${
                      checked
                        ? 'border-[#527D87] bg-[#527D87]/20 text-[#E9E3D8]'
                        : 'border-[#252C36] bg-[#171D29] text-[#969BA8]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleId(keyEventIds, 'keyEventIds', opt.id)}
                      className="accent-[#527D87]"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </div>

        {/* Step 7: Case Explanation */}
        <label className="flex flex-col gap-1.5 text-xs">
          <span className="font-mono-code uppercase tracking-wider text-[#D7BE91]">
            7. Final Case Explanation
          </span>
          <textarea
            value={explanation}
            onChange={(e) => {
              updateField('explanation', e.target.value);
              setValidationError(null);
            }}
            rows={3}
            maxLength={2500}
            placeholder="Summarize how the culprit had motive, exploited the opportunity window, and contradicted physical evidence..."
            aria-label="Final case explanation"
            className="w-full min-w-0 rounded border border-[#252C36] bg-[#0A0B0F] p-3 text-xs text-[#E9E3D8]"
          />
        </label>

        {validationError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded border border-[#8F303B] bg-[#8F303B]/20 px-3 py-2 text-xs text-[#F2A3AC]"
          >
            <AlertCircle size={14} aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#252C36] pt-3">
          <div className="flex items-center gap-2 text-xs text-[#969BA8]">
            <Scale size={14} className="text-[#B89B65]" aria-hidden="true" />
            <span>
              Minimum proof target: {activeCase.proofConditions.minimumSupportingEvidenceCount} key
              exhibits & {activeCase.proofConditions.minimumDeductionScore}% deduction threshold
            </span>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded border border-[#D7BE91] bg-[#B89B65]/25 px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#D7BE91] hover:bg-[#B89B65]/35"
          >
            <Gavel size={14} aria-hidden="true" /> Submit Formal Accusation
          </button>
        </div>
      </form>

      {lastEvaluation && (
        <div
          data-testid="accusation-evaluation-summary"
          className="rounded-md border p-4 text-xs"
          style={{
            borderColor: lastEvaluation.isCorrect ? '#B89B65' : '#8F303B',
            backgroundColor: lastEvaluation.isCorrect
              ? 'rgba(184, 155, 101, 0.14)'
              : 'rgba(143, 48, 59, 0.16)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#E9E3D8]">
              {lastEvaluation.isCorrect ? (
                <CheckCircle2 size={16} className="text-[#D7BE91]" aria-hidden="true" />
              ) : (
                <ShieldAlert size={16} className="text-[#F2A3AC]" aria-hidden="true" />
              )}
              Verdict: {lastEvaluation.verdict.toUpperCase()} — Grade {lastEvaluation.grade} (
              {lastEvaluation.score}/100)
            </span>
            <span className="font-mono-code text-[#D7BE91]">+{lastEvaluation.xpAwarded} XP</span>
          </div>
          <p className="mt-1.5 text-[#E9E3D8]/90">{lastEvaluation.feedbackSummary}</p>
        </div>
      )}
    </section>
  );
}
