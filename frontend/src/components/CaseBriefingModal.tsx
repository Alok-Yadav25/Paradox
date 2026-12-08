import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { ArrowRight, Clock, FileText, MapPin, ShieldAlert, SkipForward } from 'lucide-react';
import type { GroundTruth } from '../game/core/types';

export interface CaseBriefingModalProps {
  caseDef: GroundTruth;
  timedMode?: boolean;
  timeLimitSeconds?: number | null;
  onStartInvestigation: () => void;
}

/**
 * Case briefing dossier rendered at the start of a case (`currentPhase === 'briefing'`).
 * Includes a Skip Briefing option per Section 22 / cinematic skip support.
 */
export function CaseBriefingModal({
  caseDef,
  timedMode = false,
  timeLimitSeconds,
  onStartInvestigation,
}: CaseBriefingModalProps) {
  const dialogRef = useDialogAccessibility(true, onStartInvestigation);

  const suspects = caseDef.characters.filter((c) => c.isSuspect !== false);
  const startLocation = caseDef.locations.find((l) => l.unlockedByDefault) ?? caseDef.locations[0];

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="briefing-case-title"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-8 bg-[#06070a]/90 backdrop-blur-md"
    >
      <div className="noir-panel-brass max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <p className="font-mono-code text-xs uppercase tracking-[0.22em] text-[var(--accent-primary)]">
              Case Briefing · Chapter {caseDef.chapter} · {caseDef.difficulty.toUpperCase()}
            </p>
            <h1 id="briefing-case-title" className="font-display text-2xl sm:text-3xl mt-1">
              {caseDef.title}
            </h1>
            {caseDef.subtitle && (
              <p className="font-editorial italic text-lg text-[var(--accent-highlight)] mt-1">
                {caseDef.subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onStartInvestigation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs uppercase tracking-[0.16em] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-highlight)] hover:border-[var(--border-strong)] cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
            Skip Briefing
          </button>
        </div>

        <p className="text-sm text-[var(--text-primary)] leading-relaxed">
          {caseDef.synopsis ?? caseDef.incident.summary}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs font-mono-code uppercase tracking-[0.18em] text-[var(--accent-danger)]">
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              Victim & Incident Dossier
            </div>
            <p className="text-sm font-semibold">{caseDef.victim.name}</p>
            <p className="text-xs text-[var(--text-secondary)]">
              {caseDef.victim.age} · {caseDef.victim.occupation}
            </p>
            <p className="text-xs text-[var(--text-primary)] mt-1">
              <strong>Cause:</strong> {caseDef.victim.causeOfDeath}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              <strong>Window:</strong> {caseDef.victim.timeOfDeathWindow.earliest} –{' '}
              {caseDef.victim.timeOfDeathWindow.latest} · Discovered{' '}
              {caseDef.incident.discoveryTime}
            </p>
          </div>

          <div className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs font-mono-code uppercase tracking-[0.18em] text-[var(--accent-info)]">
              <MapPin className="w-4 h-4" aria-hidden="true" />
              Primary Scene & Parameters
            </div>
            <p className="text-sm font-semibold">{startLocation?.name ?? 'Crime Scene'}</p>
            <p className="text-xs text-[var(--text-secondary)]">{startLocation?.description}</p>
            <div className="mt-1 flex flex-wrap gap-2 text-[11px] font-mono-code text-[var(--text-secondary)]">
              <span className="px-2 py-0.5 border border-[var(--border-subtle)]">
                {suspects.length} Persons of Interest
              </span>
              <span className="px-2 py-0.5 border border-[var(--border-subtle)]">
                {caseDef.evidence.length} Evidence Leads
              </span>
              {timedMode && timeLimitSeconds ? (
                <span className="px-2 py-0.5 border border-[var(--accent-danger)] text-[var(--accent-highlight)] inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" aria-hidden="true" />
                  Clock: {Math.round(timeLimitSeconds / 60)}m · Max 3 Hints
                </span>
              ) : (
                <span className="px-2 py-0.5 border border-[var(--border-subtle)]">
                  Untimed Investigation
                </span>
              )}
            </div>
          </div>
        </div>

        <div>
          <p className="font-mono-code text-[11px] uppercase tracking-[0.18em] text-[var(--accent-primary)] mb-2 flex items-center gap-2">
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            Persons of Interest on Record
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {suspects.map((suspect) => (
              <div
                key={suspect.id}
                className="p-3 border border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 shrink-0"
                    style={{ backgroundColor: suspect.outfitPalette.accent }}
                    aria-hidden="true"
                  />
                  <p className="text-xs font-semibold truncate">{suspect.name}</p>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  {suspect.occupation}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onStartInvestigation}
            className="inline-flex items-center gap-2 px-6 py-3 text-xs uppercase tracking-[0.2em] font-semibold bg-[var(--accent-primary)] text-[#0a0b0f] hover:bg-[var(--accent-highlight)] transition-colors cursor-pointer"
          >
            Enter Crime Scene
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
