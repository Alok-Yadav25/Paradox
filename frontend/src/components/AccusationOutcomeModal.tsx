import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { useState, type ReactNode } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  FolderOpen,
  Home,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import type { EvaluationResult, GroundTruth } from '../game/core/types';

export interface ReconstructionPreviewStep {
  timestamp: string;
  title: string;
  narrative: string;
  locationName?: string;
  participants?: string[];
}

export interface AccusationOutcomeModalProps {
  open: boolean;
  caseDef: GroundTruth;
  evaluation: EvaluationResult;
  playTimeSeconds: number;
  discoveredEvidenceCount: number;
  reconstructionSummary?: {
    title: string;
    epilogue: string;
    steps: ReconstructionPreviewStep[];
  };
  reconstructionCinema?: ReactNode;
  onReplay: () => void;
  onReturnToArchive: () => void;
  onReturnToMenu: () => void;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

/**
 * Multi-ending Final Accusation Conclusion & Canonical Ground-Truth Reconstruction Modal.
 * Generates a strictly spoiler-free shareable completion report.
 */
export function AccusationOutcomeModal({
  open,
  caseDef,
  evaluation,
  playTimeSeconds,
  discoveredEvidenceCount,
  reconstructionSummary,
  reconstructionCinema,
  onReplay,
  onReturnToArchive,
  onReturnToMenu,
}: AccusationOutcomeModalProps) {
  const [copyFailed, setCopyFailed] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  const dialogRef = useDialogAccessibility(open);

  if (!open) return null;

  const culpritChar = caseDef.characters.find((c) => c.id === evaluation.canonicalReveal.culpritId);

  const verdictLabel =
    evaluation.verdict === 'solved'
      ? 'CASE CLOSED — VERIFIED CONVICTION'
      : evaluation.verdict === 'partial'
        ? 'PARTIAL CASE — INCOMPLETE PROOF'
        : evaluation.verdict === 'insufficient_proof'
          ? 'RIGHT SUSPECT — INSUFFICIENT EVIDENCE'
          : 'MISTRIAL — WRONG CULPRIT ACCUSED';

  const spoilerFreeReport = [
    `PARADOX — The Art of Deception`,
    `Case: ${caseDef.title} (Ch. ${caseDef.chapter} · ${caseDef.mode.toUpperCase()} · ${caseDef.difficulty.toUpperCase()})`,
    `Verdict: ${evaluation.isCorrect ? 'SOLVED' : 'UNRESOLVED'} | Grade: ${evaluation.grade} (${evaluation.score}/100)`,
    `Clues Recovered: ${discoveredEvidenceCount}/${caseDef.evidence.length} | Time: ${formatDuration(playTimeSeconds)}`,
    `[Spoiler-Free Case Completion Dossier]`,
  ].join('\n');

  const handleCopyReport = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(spoilerFreeReport);
      setCopyFailed(false);
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2500);
    } catch {
      setCopyFailed(true);
    }
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="outcome-verdict-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050608]/92 backdrop-blur-md"
    >
      <div className="noir-panel-brass max-w-5xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8">
        <div className="flex flex-col gap-6">
          {copyFailed && (
            <div role="status" className="border border-[var(--border-strong)] p-3">
              <p className="text-xs text-[var(--accent-highlight)]">
                Clipboard unavailable. Select and copy your report below.
              </p>
              <pre className="mt-2 whitespace-pre-wrap text-xs select-text">
                {spoilerFreeReport}
              </pre>
            </div>
          )}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
            <div>
              <p
                className="font-mono-code text-xs uppercase tracking-[0.22em]"
                style={{
                  color: evaluation.isCorrect ? 'var(--accent-highlight)' : 'var(--accent-danger)',
                }}
              >
                {verdictLabel}
              </p>
              <h1 id="outcome-verdict-title" className="font-display text-2xl sm:text-3xl mt-1">
                {caseDef.title}
              </h1>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                {evaluation.feedbackSummary}
              </p>
            </div>

            <div className="flex items-center gap-4 border border-[var(--border-strong)] bg-[var(--bg-secondary)] px-5 py-3">
              <div className="text-center">
                <p className="font-mono-code text-[10px] uppercase tracking-[0.2em] text-[var(--text-secondary)]">
                  Grade
                </p>
                <p className="font-display text-4xl text-[var(--accent-highlight)] leading-none mt-1">
                  {evaluation.grade}
                </p>
              </div>
              <div className="h-10 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
              <div>
                <p className="font-mono-code text-xs text-[var(--text-primary)]">
                  Score: <strong>{evaluation.score}/100</strong>
                </p>
                <p className="font-mono-code text-xs text-[var(--accent-info)] mt-0.5">
                  +{evaluation.xpAwarded} Detective XP
                </p>
              </div>
            </div>
          </div>

          {/* Optional 3D Reconstruction Cinema */}
          {reconstructionCinema && (
            <div className="shrink-0 border border-[var(--border-subtle)] bg-[#07080c] overflow-hidden">
              {reconstructionCinema}
            </div>
          )}

          {/* Verdict Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { label: 'Culprit Identified', ok: evaluation.culpritMatched },
              { label: 'Motive Substantiated', ok: evaluation.motiveMatched },
              { label: 'Opportunity Established', ok: evaluation.opportunityMatched },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3.5 border flex items-center justify-between gap-2 bg-[var(--bg-secondary)]"
                style={{
                  borderColor: item.ok ? 'var(--accent-primary)' : 'var(--accent-danger)',
                }}
              >
                <span className="text-xs font-medium">{item.label}</span>
                {item.ok ? (
                  <CheckCircle2
                    className="w-4 h-4 text-[var(--accent-highlight)]"
                    aria-hidden="true"
                  />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-[var(--accent-danger)]" aria-hidden="true" />
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
              <p className="font-mono-code text-[10px] uppercase text-[var(--text-secondary)]">
                Supporting Evidence
              </p>
              <p className="text-base font-semibold mt-1">
                {evaluation.matchedEvidenceIds.length} /{' '}
                {evaluation.matchedEvidenceIds.length + evaluation.missingEvidenceIds.length}
              </p>
            </div>
            <div className="p-3 border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
              <p className="font-mono-code text-[10px] uppercase text-[var(--text-secondary)]">
                Contradictions Exposed
              </p>
              <p className="text-base font-semibold mt-1">
                {evaluation.matchedContradictionIds.length}
              </p>
            </div>
            <div className="p-3 border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
              <p className="font-mono-code text-[10px] uppercase text-[var(--text-secondary)]">
                Key Timeline Events
              </p>
              <p className="text-base font-semibold mt-1">
                {evaluation.matchedTimelineEventIds.length}
              </p>
            </div>
            <div className="p-3 border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
              <p className="font-mono-code text-[10px] uppercase text-[var(--text-secondary)]">
                Misleading Traps Used
              </p>
              <p className="text-base font-semibold mt-1 text-[var(--accent-danger)]">
                {evaluation.misleadingEvidenceUsedIds.length}
              </p>
            </div>
          </div>

          {/* Canonical Ground Truth Reveal */}
          <div className="p-5 border border-[var(--border-strong)] bg-[var(--bg-secondary)] flex flex-col gap-3">
            <div className="flex items-center gap-2 font-mono-code text-xs uppercase tracking-[0.18em] text-[var(--accent-primary)]">
              <Award className="w-4 h-4" aria-hidden="true" />
              Canonical Ground-Truth Reconstruction
            </div>
            <p className="text-sm">
              <strong>True Culprit:</strong>{' '}
              {culpritChar?.name ?? evaluation.canonicalReveal.culpritId} —{' '}
              <span className="text-[var(--text-secondary)]">
                {evaluation.canonicalReveal.motiveSummary}
              </span>
            </p>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              <strong>Method & Opportunity:</strong> {evaluation.canonicalReveal.opportunitySummary}
            </p>
            <p className="font-editorial italic text-base text-[var(--accent-highlight)]">
              {reconstructionSummary?.epilogue ?? evaluation.canonicalReveal.keyRevealText}
            </p>

            <div className="mt-2 border-t border-[var(--border-subtle)] pt-3">
              <p className="font-mono-code text-[10px] uppercase tracking-[0.18em] text-[var(--text-secondary)] mb-2">
                Verified Sequence of Events
              </p>
              <ol className="space-y-2">
                {(
                  reconstructionSummary?.steps ??
                  caseDef.canonicalTimeline
                    .slice()
                    .sort((a, b) => a.orderIndex - b.orderIndex)
                    .map((evt) => ({
                      timestamp: evt.timestamp,
                      title: evt.title,
                      narrative: evt.description,
                    }))
                ).map((step, idx) => (
                  <li
                    key={`${step.timestamp}-${idx}`}
                    className="text-xs flex gap-3 items-baseline border-l-2 border-[var(--accent-primary)] pl-3"
                  >
                    <span className="font-mono-code text-[var(--accent-highlight)] shrink-0">
                      {step.timestamp}
                    </span>
                    <div>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {step.title}:{' '}
                      </span>
                      <span className="text-[var(--text-secondary)]">{step.narrative}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* Spoiler-free shareable report & actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => void handleCopyReport()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs uppercase tracking-[0.16em] border border-[var(--border-strong)] bg-[var(--bg-secondary)] text-[var(--accent-highlight)] hover:bg-[rgba(184,155,101,0.14)] cursor-pointer"
            >
              {copiedReport ? (
                <Check className="w-3.5 h-3.5 text-[var(--accent-info)]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {copiedReport ? 'Spoiler-Free Report Copied' : 'Share Spoiler-Free Report'}
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onReplay}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-[0.16em] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-[var(--accent-primary)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Replay Case
              </button>
              <button
                type="button"
                onClick={onReturnToArchive}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-[0.16em] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-[var(--accent-primary)] cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                Case Archive
              </button>
              <button
                type="button"
                onClick={onReturnToMenu}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs uppercase tracking-[0.16em] font-semibold bg-[var(--accent-primary)] text-[#0a0b0f] hover:bg-[var(--accent-highlight)] cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" aria-hidden="true" />
                Main Menu
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
