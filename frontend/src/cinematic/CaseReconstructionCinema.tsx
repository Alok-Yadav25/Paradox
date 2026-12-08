import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FastForward, Pause, Play, RotateCcw, X } from 'lucide-react';
import type { EvaluationResult, GroundTruth } from '../game/core/types';
import { CharacterPortrait2D } from '../characters';
import { buildReconstructionBeats, type ReconstructionBeat } from './reconstructionUtils';
import { detectWebGL2Support } from './webglCapability';

export interface CaseReconstructionCinemaProps {
  caseDef: GroundTruth;
  evaluation?: EvaluationResult | null;
  steps?: ReconstructionBeat[];
  autoPlay?: boolean;
  stepDurationMs?: number;
  force2D?: boolean;
  reducedMotion?: boolean;
  onComplete?: () => void;
  onClose?: () => void;
  className?: string;
}

const LazyReconstructionStage3D = lazy(() => import('./ReconstructionStage3D'));

export function CaseReconstructionCinema({
  caseDef,
  evaluation = null,
  steps,
  autoPlay = false,
  stepDurationMs = 3600,
  force2D = false,
  reducedMotion = false,
  onComplete,
  onClose,
  className = '',
}: CaseReconstructionCinemaProps) {
  const beats = useMemo(
    () => (steps && steps.length > 0 ? steps : buildReconstructionBeats(caseDef, evaluation)),
    [steps, caseDef, evaluation],
  );

  const [cursor, setCursor] = useState({ caseId: caseDef.caseId, index: 0 });
  const currentIndex =
    cursor.caseId === caseDef.caseId ? Math.max(0, Math.min(cursor.index, beats.length - 1)) : 0;

  const setCurrentIndex = (next: number | ((prev: number) => number)) => {
    setCursor((prev) => {
      const base =
        prev.caseId === caseDef.caseId ? Math.max(0, Math.min(prev.index, beats.length - 1)) : 0;
      const computed = typeof next === 'function' ? next(base) : next;
      return {
        caseId: caseDef.caseId,
        index: Math.max(0, Math.min(computed, beats.length - 1)),
      };
    });
  };

  const [isPlaying, setIsPlaying] = useState(autoPlay && !reducedMotion);
  const [webglReady] = useState(() => !force2D && detectWebGL2Support());

  const activeBeat = beats[currentIndex] ?? beats[0];

  useEffect(() => {
    if (!isPlaying || reducedMotion || beats.length <= 1) return;
    const timer = window.setTimeout(() => {
      if (currentIndex < beats.length - 1) {
        setCursor({ caseId: caseDef.caseId, index: currentIndex + 1 });
      } else {
        setIsPlaying(false);
        onComplete?.();
      }
    }, stepDurationMs);
    return () => window.clearTimeout(timer);
  }, [
    isPlaying,
    reducedMotion,
    currentIndex,
    beats.length,
    stepDurationMs,
    onComplete,
    caseDef.caseId,
  ]);

  const activeParticipants = useMemo(
    () => caseDef.characters.filter((c) => activeBeat?.participantIds.includes(c.id)),
    [caseDef.characters, activeBeat],
  );

  const handleSkipToEnd = () => {
    setIsPlaying(false);
    setCurrentIndex(Math.max(0, beats.length - 1));
    onComplete?.();
  };

  return (
    <section
      aria-label="Case Reconstruction Cinema"
      className={`noir-panel-brass relative flex flex-col overflow-hidden bg-[#0a0b0f] text-[#e9e3d8] ${className}`}
    >
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252c36] bg-[#101218]/90 px-4 py-3">
        <div>
          <p className="font-mono-code text-[11px] uppercase tracking-[0.22em] text-[#b89b65]">
            Canonical Case Reconstruction
          </p>
          <h3 className="font-display text-base tracking-wide text-[#e9e3d8]">{caseDef.title}</h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded border border-[#252c36] bg-[#171d29] px-2 py-0.5 font-mono-code text-xs text-[#d7be91]">
            Beat {currentIndex + 1} / {beats.length}
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reconstruction"
              className="rounded border border-[#252c36] p-1.5 text-[#969ba8] hover:border-[#b89b65] hover:text-[#e9e3d8]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Viewport Stage: 3D when WebGL2 active, interactive Noir Storyboard SVG fallback otherwise */}
      <div className="relative min-h-[260px] w-full bg-[#0a0b0f]">
        {webglReady ? (
          <Suspense
            fallback={
              <div className="flex h-[260px] items-center justify-center text-sm text-[#969ba8]">
                Initializing 3D reconstruction stage...
              </div>
            }
          >
            <LazyReconstructionStage3D
              caseDef={caseDef}
              beat={activeBeat}
              beatIndex={currentIndex}
              reducedMotion={reducedMotion}
            />
          </Suspense>
        ) : (
          <div
            data-testid="reconstruction-2d-stage"
            className="relative flex min-h-[260px] flex-col justify-between overflow-hidden bg-[radial-gradient(circle_at_50%_20%,rgba(82,125,135,0.18),rgba(10,11,15,0.98))] p-5"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="rounded border border-[#b89b65]/40 bg-[#171d29]/80 px-2.5 py-1 font-mono-code text-[#d7be91]">
                {activeBeat?.timestamp}
              </span>
              <span className="font-mono-code uppercase tracking-wider text-[#969ba8]">
                {activeBeat?.locationName}
              </span>
            </div>

            <div className="my-4 flex flex-wrap items-center justify-center gap-4">
              {activeParticipants.length > 0 ? (
                activeParticipants.map((person) => (
                  <div
                    key={person.id}
                    className="flex flex-col items-center gap-1.5 rounded border border-[#252c36] bg-[#101218]/80 p-2"
                  >
                    <CharacterPortrait2D
                      character={person}
                      expression={person.id === caseDef.culpritId ? 'clenched' : 'wide_eyed'}
                      size={84}
                    />
                    <span className="text-xs font-medium text-[#e9e3d8]">{person.name}</span>
                  </div>
                ))
              ) : (
                <div className="rounded border border-[#252c36] bg-[#101218]/75 px-5 py-6 text-center">
                  <p className="font-display text-sm text-[#d7be91]">{activeBeat?.locationName}</p>
                  <p className="mt-1 text-xs text-[#969ba8]">Incident Timeline Reconstruction</p>
                </div>
              )}
            </div>

            <div className="h-1 w-full overflow-hidden rounded bg-[#171d29]">
              <div
                className="h-full bg-[#b89b65] transition-all"
                style={{
                  width: `${Math.round(((currentIndex + 1) / Math.max(1, beats.length)) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Narration Caption & Scrubber Controls */}
      <div className="space-y-3 border-t border-[#252c36] bg-[#101218] p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono-code text-xs text-[#b89b65]">{activeBeat?.timestamp}</span>
              {activeBeat?.isKeyBeat && (
                <span className="rounded bg-[#8f303b]/30 px-1.5 py-0.5 font-mono-code text-[10px] uppercase tracking-wider text-[#e9e3d8]">
                  Crucial Moment
                </span>
              )}
            </div>
            <h4 className="mt-0.5 font-display text-sm text-[#e9e3d8]">{activeBeat?.title}</h4>
            <p className="mt-1 text-sm leading-relaxed text-[#969ba8]">{activeBeat?.narration}</p>
          </div>
        </div>

        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Reconstruction timeline beats"
        >
          {beats.map((beat, idx) => (
            <button
              key={beat.id}
              type="button"
              role="tab"
              aria-selected={idx === currentIndex}
              onClick={() => {
                setIsPlaying(false);
                setCurrentIndex(idx);
              }}
              className={`rounded border px-2 py-1 font-mono-code text-[11px] transition-colors ${
                idx === currentIndex
                  ? 'border-[#b89b65] bg-[#b89b65]/20 text-[#d7be91]'
                  : 'border-[#252c36] bg-[#171d29] text-[#969ba8] hover:border-[#b89b65]/50'
              }`}
            >
              {beat.timestamp}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCurrentIndex((prev) => Math.max(0, prev - 1));
              }}
              disabled={currentIndex === 0}
              aria-label="Previous beat"
              className="inline-flex items-center gap-1 rounded border border-[#252c36] bg-[#171d29] px-2.5 py-1.5 text-xs text-[#e9e3d8] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>

            <button
              type="button"
              onClick={() => {
                if (currentIndex >= beats.length - 1) {
                  setCurrentIndex(0);
                }
                setIsPlaying((prev) => !prev);
              }}
              aria-label={isPlaying ? 'Pause reconstruction' : 'Play reconstruction'}
              className="inline-flex items-center gap-1.5 rounded border border-[#b89b65]/60 bg-[#b89b65]/20 px-3 py-1.5 text-xs font-medium text-[#d7be91]"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCurrentIndex((prev) => Math.min(beats.length - 1, prev + 1));
              }}
              disabled={currentIndex >= beats.length - 1}
              aria-label="Next beat"
              className="inline-flex items-center gap-1 rounded border border-[#252c36] bg-[#171d29] px-2.5 py-1.5 text-xs text-[#e9e3d8] disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCurrentIndex(0);
              }}
              className="inline-flex items-center gap-1 rounded border border-[#252c36] px-2.5 py-1.5 text-xs text-[#969ba8] hover:text-[#e9e3d8]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restart
            </button>
            <button
              type="button"
              onClick={handleSkipToEnd}
              className="inline-flex items-center gap-1 rounded border border-[#252c36] px-2.5 py-1.5 text-xs text-[#d7be91] hover:border-[#b89b65]"
            >
              <FastForward className="h-3.5 w-3.5" />
              Skip to Verdict
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
