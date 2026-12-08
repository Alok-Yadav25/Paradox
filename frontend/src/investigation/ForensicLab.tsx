import React, { useMemo, useState } from 'react';
import {
  Activity,
  AudioWaveform,
  CheckCircle2,
  Clock,
  FileDiff,
  Fingerprint,
  FlaskConical,
  KeyRound,
  LockOpen,
  RotateCw,
  ScanEye,
  Sparkles,
} from 'lucide-react';
import { audioEngine } from '../audio';
import type { Evidence, ForensicPuzzleType, GroundTruth } from '../game/core/types';
import { useGameStore } from '../stores/useGameStore';
import { deterministicHash } from './types';

export interface ForensicLabProps {
  caseDef?: GroundTruth;
  initialEvidenceId?: string;
  onPuzzleCompleted?: (evidenceId: string) => void;
  className?: string;
}

interface PuzzleMetadata {
  label: string;
  description: string;
  icon: React.ReactElement;
}

const PUZZLE_META: Record<Exclude<ForensicPuzzleType, 'none'>, PuzzleMetadata> = {
  uv_scan: {
    label: 'Ultraviolet Fluorescence Scan',
    description: 'Sweep the 365nm UV beam across the exhibit to expose bleached ink markers.',
    icon: <ScanEye size={16} aria-hidden="true" />,
  },
  fingerprint: {
    label: 'Latent Ridge Alignment',
    description:
      'Rotate and offset the lifted ridge impression until it aligns with the control sample.',
    icon: <Fingerprint size={16} aria-hidden="true" />,
  },
  cipher: {
    label: 'Caesar Substitution Decoder',
    description: 'Rotate the cipher wheel to recover the plain-text archival authorization tag.',
    icon: <KeyRound size={16} aria-hidden="true" />,
  },
  audio_spectrum: {
    label: 'Acoustic Spectrum Reconstruction',
    description: 'Reorder corrupted magnetic tape segments to restore harmonic continuity.',
    icon: <AudioWaveform size={16} aria-hidden="true" />,
  },
  timeline_align: {
    label: 'Chronometric Mechanism Alignment',
    description:
      'Calibrate the three mechanical stress dials to reproduce the exact fracture notch.',
    icon: <Clock size={16} aria-hidden="true" />,
  },
  document_compare: {
    label: 'Archival Clause Comparison',
    description: 'Inspect both ledgers side-by-side and flag all three altered entries.',
    icon: <FileDiff size={16} aria-hidden="true" />,
  },
  chemical_trace: {
    label: 'Reagent Spectrometry Match',
    description: 'Adjust absorption peaks and solvent pH to match the recovered trace profile.',
    icon: <Activity size={16} aria-hidden="true" />,
  },
};

function caesarShiftText(text: string, shift: number): string {
  const normalized = ((shift % 26) + 26) % 26;
  return text
    .toUpperCase()
    .split('')
    .map((ch) => {
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) {
        return String.fromCharCode(((code - 65 + normalized) % 26) + 65);
      }
      return ch;
    })
    .join('');
}

interface MinigameProps {
  evidence: Evidence;
  onComplete: () => void;
}

function UvScanPuzzle({ evidence, onComplete }: MinigameProps): React.ReactElement {
  const seed = deterministicHash(evidence.id);
  const targets = useMemo(() => {
    const labels = ['UV-ALPHA', 'AUDIT-FLAG', 'TRACE-SEAL'];
    return labels.map((label, idx) => ({
      id: `uv-${idx}`,
      label,
      x: 20 + ((seed >>> (idx * 5)) % 60),
      y: 22 + ((seed >>> (idx * 7 + 3)) % 56),
    }));
  }, [seed]);

  const [beamX, setBeamX] = useState(50);
  const [beamY, setBeamY] = useState(50);
  const [revealedIds, setRevealedIds] = useState<string[]>([]);

  const updateBeam = (nx: number, ny: number, forceRevealId?: string) => {
    const rx = Math.round(Math.max(0, Math.min(100, nx)));
    const ry = Math.round(Math.max(0, Math.min(100, ny)));
    setBeamX(rx);
    setBeamY(ry);
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (forceRevealId) {
        next.add(forceRevealId);
      }
      for (const target of targets) {
        if (Math.hypot(rx - target.x, ry - target.y) <= 16) {
          next.add(target.id);
        }
      }
      return next.size === prev.length ? prev : Array.from(next);
    });
  };

  const allFound = revealedIds.length === targets.length;

  return (
    <div className="space-y-4">
      <div
        role="region"
        aria-label="UV Scan Surface"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          updateBeam(
            ((e.clientX - rect.left) / rect.width) * 100,
            ((e.clientY - rect.top) / rect.height) * 100,
          );
        }}
        className="relative h-56 w-full overflow-hidden rounded-md border border-[#527D87]/50 bg-[#0A0B0F]"
        style={{
          backgroundImage: `radial-gradient(circle 72px at ${beamX}% ${beamY}%, rgba(82, 125, 135, 0.42), rgba(10, 11, 15, 0.96) 72%)`,
        }}
      >
        <div className="pointer-events-none absolute inset-x-4 top-3 flex justify-between font-mono-code text-[11px] text-[#969BA8]">
          <span>EXHIBIT: {evidence.name}</span>
          <span>
            UV MARKERS: {revealedIds.length}/{targets.length}
          </span>
        </div>

        {targets.map((target) => {
          const found = revealedIds.includes(target.id);
          const dist = Math.hypot(beamX - target.x, beamY - target.y);
          const visible = found || dist <= 18;
          return (
            <button
              key={target.id}
              type="button"
              onClick={() => {
                updateBeam(target.x, target.y, target.id);
                audioEngine.playSfx('ui_select');
              }}
              aria-label={`Inspect UV zone ${target.label}`}
              style={{ left: `${target.x}%`, top: `${target.y}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded border px-2 py-1 font-mono-code text-[11px] transition-opacity ${
                visible
                  ? 'border-[#8AC4D0] bg-[#527D87]/35 text-[#E9E3D8] opacity-100'
                  : 'border-dashed border-[#527D87]/30 bg-transparent text-transparent opacity-30 hover:opacity-70'
              }`}
            >
              {visible ? target.label : 'Scan'}
            </button>
          );
        })}
      </div>

      {/* Keyboard / Slider Beam Positioning */}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs text-[#969BA8]">
          <span>UV Beam Horizontal ({beamX}%)</span>
          <input
            type="range"
            min={0}
            max={100}
            value={beamX}
            onChange={(e) => updateBeam(Number(e.target.value), beamY)}
            aria-label="UV beam horizontal position"
            className="accent-[#527D87]"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[#969BA8]">
          <span>UV Beam Vertical ({beamY}%)</span>
          <input
            type="range"
            min={0}
            max={100}
            value={beamY}
            onChange={(e) => updateBeam(beamX, Number(e.target.value))}
            aria-label="UV beam vertical position"
            className="accent-[#527D87]"
          />
        </label>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-[#969BA8]">
          {allFound
            ? 'All fluorescent ink markers logged.'
            : 'Sweep cursor or click UV sectors to expose all 3 hidden markers.'}
        </span>
        <button
          type="button"
          onClick={onComplete}
          disabled={!allFound}
          className="inline-flex items-center gap-1.5 rounded border border-[#B89B65] bg-[#B89B65]/25 px-4 py-1.5 text-xs font-semibold text-[#D7BE91] disabled:opacity-40"
        >
          <LockOpen size={13} aria-hidden="true" /> Log UV Findings
        </button>
      </div>
    </div>
  );
}

function FingerprintPuzzle({ evidence, onComplete }: MinigameProps): React.ReactElement {
  const seed = deterministicHash(evidence.id);
  const targetAngle = ((seed % 11) + 1) * 15; // 15..165 deg
  const targetOffset = ((seed >>> 4) % 5) - 2; // -2..+2

  const [angle, setAngle] = useState(0);
  const [offset, setOffset] = useState(0);

  const angleDiff = Math.min(Math.abs(angle - targetAngle), 360 - Math.abs(angle - targetAngle));
  const offsetDiff = Math.abs(offset - targetOffset);
  const matchScore = Math.max(0, Math.round(100 - angleDiff * 0.7 - offsetDiff * 14));
  const isAligned = angle === targetAngle && offset === targetOffset;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col items-center justify-center rounded border border-[#252C36] bg-[#0A0B0F] p-4">
          <span className="font-mono-code mb-2 text-[11px] text-[#D7BE91]">
            REFERENCE CONTROL PRINT
          </span>
          <svg
            width="120"
            height="120"
            viewBox="0 0 100 100"
            aria-label="Reference fingerprint ridge pattern"
          >
            <g
              transform={`translate(50 50) rotate(${targetAngle}) translate(0 ${targetOffset * 3})`}
            >
              {[14, 22, 30, 38].map((r) => (
                <ellipse
                  key={r}
                  cx="0"
                  cy="0"
                  rx={r * 0.72}
                  ry={r}
                  fill="none"
                  stroke="#B89B65"
                  strokeWidth="2"
                  strokeDasharray="10 4"
                />
              ))}
              <line x1="0" y1="-42" x2="0" y2="42" stroke="#D7BE91" strokeWidth="1.2" />
            </g>
          </svg>
        </div>

        <div className="flex flex-col items-center justify-center rounded border border-[#527D87]/50 bg-[#0A0B0F] p-4">
          <span className="font-mono-code mb-2 text-[11px] text-[#95C6D1]">
            CANDIDATE LIFT · MATCH {matchScore}%
          </span>
          <svg
            width="120"
            height="120"
            viewBox="0 0 100 100"
            aria-label="Candidate fingerprint ridge pattern"
          >
            <g transform={`translate(50 50) rotate(${angle}) translate(0 ${offset * 3})`}>
              {[14, 22, 30, 38].map((r) => (
                <ellipse
                  key={r}
                  cx="0"
                  cy="0"
                  rx={r * 0.72}
                  ry={r}
                  fill="none"
                  stroke={isAligned ? '#D7BE91' : '#527D87'}
                  strokeWidth="2.2"
                  strokeDasharray="10 4"
                />
              ))}
              <line x1="0" y1="-42" x2="0" y2="42" stroke="#95C6D1" strokeWidth="1.2" />
            </g>
          </svg>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs text-[#969BA8]">
          <span>
            Rotation Angle ({angle}°) — Target: {targetAngle}°
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAngle((a) => (a - 15 + 360) % 360)}
              className="rounded border border-[#252C36] bg-[#171D29] px-2 py-1 text-xs text-[#E9E3D8]"
            >
              -15°
            </button>
            <input
              type="range"
              min={0}
              max={345}
              step={15}
              value={angle}
              onChange={(e) => setAngle(Number(e.target.value))}
              aria-label="Fingerprint rotation angle"
              className="flex-1 accent-[#B89B65]"
            />
            <button
              type="button"
              onClick={() => setAngle((a) => (a + 15) % 360)}
              className="rounded border border-[#252C36] bg-[#171D29] px-2 py-1 text-xs text-[#E9E3D8]"
            >
              +15°
            </button>
          </div>
        </label>

        <label className="flex flex-col gap-1 text-xs text-[#969BA8]">
          <span>
            Ridge Core Offset ({offset}) — Target: {targetOffset}
          </span>
          <input
            type="range"
            min={-3}
            max={3}
            step={1}
            value={offset}
            onChange={(e) => setOffset(Number(e.target.value))}
            aria-label="Fingerprint ridge offset"
            className="accent-[#527D87]"
          />
        </label>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onComplete}
          disabled={!isAligned}
          className="inline-flex items-center gap-1.5 rounded border border-[#B89B65] bg-[#B89B65]/25 px-4 py-1.5 text-xs font-semibold text-[#D7BE91] disabled:opacity-40"
        >
          <CheckCircle2 size={13} aria-hidden="true" /> Verify Ridge Match
        </button>
      </div>
    </div>
  );
}

function CipherPuzzle({ evidence, onComplete }: MinigameProps): React.ReactElement {
  const seed = deterministicHash(evidence.id);
  const targetShift = (seed % 11) + 2; // 2..12
  const plaintext = 'PARADOX SEAL VERIFIED';
  const ciphertext = useMemo(() => caesarShiftText(plaintext, targetShift), [targetShift]);

  const [playerShift, setPlayerShift] = useState(0);
  const decoded = useMemo(
    () => caesarShiftText(ciphertext, -playerShift),
    [ciphertext, playerShift],
  );
  const isSolved = decoded === plaintext;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded border border-[#252C36] bg-[#0A0B0F] p-4 sm:grid-cols-2">
        <div>
          <span className="font-mono-code text-[11px] uppercase text-[#969BA8]">
            Intercepted Ciphertext
          </span>
          <p className="font-mono-code mt-1 text-sm tracking-widest text-[#8F303B]">{ciphertext}</p>
        </div>
        <div>
          <span className="font-mono-code text-[11px] uppercase text-[#969BA8]">
            Decoded Output (Shift -{playerShift})
          </span>
          <p
            data-testid="cipher-decoded-preview"
            className={`font-mono-code mt-1 text-sm tracking-widest ${
              isSolved ? 'text-[#D7BE91]' : 'text-[#E9E3D8]'
            }`}
          >
            {decoded}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setPlayerShift((s) => (s - 1 + 26) % 26)}
          className="rounded border border-[#252C36] bg-[#171D29] px-3 py-1 text-xs text-[#E9E3D8]"
        >
          Wheel -1
        </button>
        <input
          type="range"
          min={0}
          max={25}
          value={playerShift}
          onChange={(e) => setPlayerShift(Number(e.target.value))}
          aria-label="Cipher wheel shift"
          className="flex-1 accent-[#B89B65]"
        />
        <button
          type="button"
          onClick={() => setPlayerShift((s) => (s + 1) % 26)}
          className="rounded border border-[#252C36] bg-[#171D29] px-3 py-1 text-xs text-[#E9E3D8]"
        >
          Wheel +1
        </button>
        <span className="font-mono-code text-xs text-[#D7BE91]">
          Target Key Offset: {targetShift}
        </span>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onComplete}
          disabled={!isSolved}
          className="inline-flex items-center gap-1.5 rounded border border-[#B89B65] bg-[#B89B65]/25 px-4 py-1.5 text-xs font-semibold text-[#D7BE91] disabled:opacity-40"
        >
          <RotateCw size={13} aria-hidden="true" /> Commit Decryption
        </button>
      </div>
    </div>
  );
}

function AudioSpectrumPuzzle({ evidence, onComplete }: MinigameProps): React.ReactElement {
  const initialOrder = useMemo(() => {
    const seed = deterministicHash(evidence.id);
    return seed % 2 === 0 ? [2, 0, 1] : [1, 2, 0];
  }, [evidence.id]);

  const [order, setOrder] = useState<number[]>(initialOrder);
  const isAligned = order[0] === 0 && order[1] === 1 && order[2] === 2;

  const swapWithNeighbor = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= order.length) return;
    setOrder((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
    audioEngine.playSfx('ui_select');
  };

  const segmentBars = [
    [22, 40, 58, 45],
    [48, 72, 88, 66],
    [62, 44, 28, 18],
  ];

  return (
    <div className="space-y-4">
      <div className="rounded border border-[#252C36] bg-[#0A0B0F] p-3">
        <p className="font-mono-code text-[11px] text-[#969BA8]">
          Arrange segments sequentially (Fragment I → Fragment II → Fragment III) to smooth the
          harmonic envelope:
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {order.map((segIdx, slotIdx) => (
            <div key={segIdx} className="rounded border border-[#252C36] bg-[#171D29] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono-code text-[#D7BE91]">
                  Fragment {segIdx === 0 ? 'I' : segIdx === 1 ? 'II' : 'III'}
                </span>
                <span className="text-[11px] text-[#969BA8]">Slot {slotIdx + 1}</span>
              </div>
              <div className="my-3 flex h-14 items-end gap-1.5" aria-hidden="true">
                {segmentBars[segIdx].map((h, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-t"
                    style={{
                      height: `${h}%`,
                      backgroundColor: isAligned ? '#B89B65' : '#527D87',
                    }}
                  />
                ))}
              </div>
              <div className="flex justify-between gap-1">
                <button
                  type="button"
                  disabled={slotIdx === 0}
                  onClick={() => swapWithNeighbor(slotIdx, -1)}
                  className="rounded border border-[#252C36] bg-[#0A0B0F] px-2 py-0.5 text-[11px] text-[#E9E3D8] disabled:opacity-35"
                >
                  ← Shift
                </button>
                <button
                  type="button"
                  disabled={slotIdx === order.length - 1}
                  onClick={() => swapWithNeighbor(slotIdx, 1)}
                  className="rounded border border-[#252C36] bg-[#0A0B0F] px-2 py-0.5 text-[11px] text-[#E9E3D8] disabled:opacity-35"
                >
                  Shift →
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onComplete}
          disabled={!isAligned}
          className="inline-flex items-center gap-1.5 rounded border border-[#B89B65] bg-[#B89B65]/25 px-4 py-1.5 text-xs font-semibold text-[#D7BE91] disabled:opacity-40"
        >
          <CheckCircle2 size={13} aria-hidden="true" /> Reconstruct Audio
        </button>
      </div>
    </div>
  );
}

function TimelineAlignPuzzle({ evidence, onComplete }: MinigameProps): React.ReactElement {
  const seed = deterministicHash(evidence.id);
  const targets = useMemo(
    () => [(seed % 5) + 2, ((seed >>> 3) % 5) + 2, ((seed >>> 6) % 5) + 2],
    [seed],
  );
  const dialLabels = ['Primary Escapement Notch', 'Pendulum Shear Angle', 'Minute Hand Force'];
  const [values, setValues] = useState<[number, number, number]>([1, 1, 1]);

  const allMatched =
    values[0] === targets[0] && values[1] === targets[1] && values[2] === targets[2];

  const updateDial = (idx: 0 | 1 | 2, val: number) => {
    setValues((prev) => {
      const next: [number, number, number] = [...prev] as [number, number, number];
      next[idx] = val;
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {dialLabels.map((label, idx) => {
          const i = idx as 0 | 1 | 2;
          const matched = values[i] === targets[i];
          return (
            <div
              key={label}
              className="rounded border p-3"
              style={{
                borderColor: matched ? '#B89B65' : '#252C36',
                backgroundColor: '#0A0B0F',
              }}
            >
              <div className="text-xs font-semibold text-[#E9E3D8]">{label}</div>
              <div className="font-mono-code mt-1 text-xs text-[#D7BE91]">
                Notch {values[i]} / Target {targets[i]}
              </div>
              <input
                type="range"
                min={1}
                max={6}
                step={1}
                value={values[i]}
                onChange={(e) => updateDial(i, Number(e.target.value))}
                aria-label={label}
                className="mt-2 w-full accent-[#B89B65]"
              />
            </div>
          );
        })}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onComplete}
          disabled={!allMatched}
          className="inline-flex items-center gap-1.5 rounded border border-[#B89B65] bg-[#B89B65]/25 px-4 py-1.5 text-xs font-semibold text-[#D7BE91] disabled:opacity-40"
        >
          <CheckCircle2 size={13} aria-hidden="true" /> Confirm Mechanical Alignment
        </button>
      </div>
    </div>
  );
}

function DocumentComparePuzzle({ evidence, onComplete }: MinigameProps): React.ReactElement {
  const seed = deterministicHash(evidence.id);
  const clauses = useMemo(() => {
    const unalteredIndex = seed % 4;
    const base = [
      {
        id: 'clause-0',
        original: 'Entry Date: 14 November — 21:30',
        suspect: 'Entry Date: 14 November — 22:45',
      },
      {
        id: 'clause-1',
        original: 'Authorization Stamp: VANCE-MASTER',
        suspect: 'Authorization Stamp: APPRENTICE-JK07',
      },
      {
        id: 'clause-2',
        original: 'Vault Balance: £18,400 Verified',
        suspect: 'Vault Balance: £4,400 Adjusted',
      },
      {
        id: 'clause-3',
        original: 'Witness Custody: Sealed Archive Locker',
        suspect: 'Witness Custody: Night Shift Courier',
      },
    ];
    return base.map((item, idx) => ({
      ...item,
      suspectText: idx === unalteredIndex ? item.original : item.suspect,
      isAltered: idx !== unalteredIndex,
    }));
  }, [seed]);

  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const targetIds = useMemo(() => clauses.filter((c) => c.isAltered).map((c) => c.id), [clauses]);
  const isSolved =
    flaggedIds.length === targetIds.length && targetIds.every((id) => flaggedIds.includes(id));

  const toggleFlag = (id: string) => {
    setFlaggedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    audioEngine.playSfx('ui_select');
  };

  return (
    <div className="space-y-3">
      {clauses.map((clause) => {
        const flagged = flaggedIds.includes(clause.id);
        return (
          <div
            key={clause.id}
            className="grid items-center gap-2 rounded border border-[#252C36] bg-[#0A0B0F] p-2.5 text-xs sm:grid-cols-12"
          >
            <div className="sm:col-span-5">
              <span className="font-mono-code block text-[10px] text-[#969BA8]">ORIGINAL</span>
              <span className="text-[#E9E3D8]">{clause.original}</span>
            </div>
            <div className="sm:col-span-5">
              <span className="font-mono-code block text-[10px] text-[#969BA8]">
                SUBMITTED COPY
              </span>
              <span className="text-[#D7BE91]">{clause.suspectText}</span>
            </div>
            <div className="sm:col-span-2 sm:text-right">
              <button
                type="button"
                onClick={() => toggleFlag(clause.id)}
                aria-pressed={flagged}
                className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                  flagged
                    ? 'border-[#8F303B] bg-[#8F303B]/30 text-[#F2A3AC]'
                    : 'border-[#252C36] bg-[#171D29] text-[#969BA8] hover:text-[#E9E3D8]'
                }`}
              >
                {flagged ? 'Discrepancy Flagged' : 'Flag Difference'}
              </button>
            </div>
          </div>
        );
      })}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onComplete}
          disabled={!isSolved}
          className="inline-flex items-center gap-1.5 rounded border border-[#B89B65] bg-[#B89B65]/25 px-4 py-1.5 text-xs font-semibold text-[#D7BE91] disabled:opacity-40"
        >
          <CheckCircle2 size={13} aria-hidden="true" /> Certify Discrepancies
        </button>
      </div>
    </div>
  );
}

function ChemicalTracePuzzle({ evidence, onComplete }: MinigameProps): React.ReactElement {
  const seed = deterministicHash(evidence.id);
  const targetPeakA = 440 + (seed % 6) * 20; // 440..540
  const targetPeakB = 560 + ((seed >>> 4) % 6) * 20; // 560..660
  const targetPh = 5 + ((seed >>> 8) % 5); // 5..9

  const [peakA, setPeakA] = useState(440);
  const [peakB, setPeakB] = useState(560);
  const [ph, setPh] = useState(7);

  const isSolved = peakA === targetPeakA && peakB === targetPeakB && ph === targetPh;

  return (
    <div className="space-y-4">
      <div className="rounded border border-[#252C36] bg-[#0A0B0F] p-3">
        <div className="mb-2 flex justify-between font-mono-code text-[11px] text-[#969BA8]">
          <span>
            GOLD: REFERENCE TRACE ({targetPeakA}nm / {targetPeakB}nm / pH {targetPh})
          </span>
          <span className="text-[#95C6D1]">TEAL: REAGENT SAMPLE</span>
        </div>
        <svg viewBox="0 0 300 80" className="h-24 w-full" aria-label="Spectrometry comparison">
          <polyline
            fill="none"
            stroke="#B89B65"
            strokeWidth="2"
            points={`10,70 ${(targetPeakA - 400) * 0.9},20 155,64 ${(targetPeakB - 400) * 0.9},14 290,70`}
          />
          <polyline
            fill="none"
            stroke="#527D87"
            strokeWidth="2"
            strokeDasharray="4 2"
            points={`10,70 ${(peakA - 400) * 0.9},20 155,64 ${(peakB - 400) * 0.9},14 290,70`}
          />
        </svg>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs text-[#969BA8]">
          <span>Peak I ({peakA} nm)</span>
          <input
            type="range"
            min={440}
            max={540}
            step={20}
            value={peakA}
            onChange={(e) => setPeakA(Number(e.target.value))}
            aria-label="Reagent Peak 1 wavelength"
            className="accent-[#527D87]"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[#969BA8]">
          <span>Peak II ({peakB} nm)</span>
          <input
            type="range"
            min={560}
            max={660}
            step={20}
            value={peakB}
            onChange={(e) => setPeakB(Number(e.target.value))}
            aria-label="Reagent Peak 2 wavelength"
            className="accent-[#527D87]"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[#969BA8]">
          <span>Solvent pH ({ph})</span>
          <input
            type="range"
            min={5}
            max={9}
            step={1}
            value={ph}
            onChange={(e) => setPh(Number(e.target.value))}
            aria-label="Solvent pH"
            className="accent-[#B89B65]"
          />
        </label>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onComplete}
          disabled={!isSolved}
          className="inline-flex items-center gap-1.5 rounded border border-[#B89B65] bg-[#B89B65]/25 px-4 py-1.5 text-xs font-semibold text-[#D7BE91] disabled:opacity-40"
        >
          <CheckCircle2 size={13} aria-hidden="true" /> Confirm Spectrometry Match
        </button>
      </div>
    </div>
  );
}

export function ForensicLab({
  caseDef: propCase,
  initialEvidenceId,
  onPuzzleCompleted,
  className = '',
}: ForensicLabProps): React.ReactElement {
  const storeCase = useGameStore((s) => s.activeCase);
  const discoveredEvidenceIds = useGameStore((s) => s.discoveredEvidenceIds);
  const solvedForensicIds = useGameStore((s) => s.solvedForensicIds);
  const completeForensicPuzzle = useGameStore((s) => s.completeForensicPuzzle);
  const inspectEvidence = useGameStore((s) => s.inspectEvidence);

  const activeCase = propCase ?? storeCase;

  const forensicCandidates = useMemo(() => {
    if (!activeCase) return [];
    const discoveredSet = new Set(discoveredEvidenceIds);
    return activeCase.evidence.filter(
      (ev) => ev.forensicPuzzleType !== 'none' && discoveredSet.has(ev.id),
    );
  }, [activeCase, discoveredEvidenceIds]);

  const [selection, setSelection] = useState<{
    initialProp?: string;
    chosenId: string;
  }>({
    initialProp: initialEvidenceId,
    chosenId: initialEvidenceId ?? '',
  });

  if (!activeCase) {
    return (
      <section className={`noir-panel p-6 text-center text-[#969BA8] ${className}`}>
        Load an active investigation case to access the Forensic Lab.
      </section>
    );
  }

  const effectiveChosenId =
    selection.initialProp === initialEvidenceId ? selection.chosenId : (initialEvidenceId ?? '');

  const activeEvidence =
    forensicCandidates.find((ev) => ev.id === effectiveChosenId) ??
    forensicCandidates.find((ev) => ev.id === initialEvidenceId) ??
    forensicCandidates[0] ??
    null;

  const setSelectedEvidenceId = (id: string) => {
    setSelection({ initialProp: initialEvidenceId, chosenId: id });
  };

  const handleSolveActive = () => {
    if (!activeEvidence) return;
    completeForensicPuzzle(activeEvidence.id);
    inspectEvidence(activeEvidence.id);
    audioEngine.playSfx('evidence_discovery');
    onPuzzleCompleted?.(activeEvidence.id);
  };

  return (
    <section
      aria-label="Forensic Laboratory"
      className={`noir-panel flex flex-col gap-4 p-5 ${className}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252C36] pb-3.5">
        <div className="flex items-center gap-3">
          <FlaskConical size={20} className="text-[#527D87]" aria-hidden="true" />
          <div>
            <h2 className="font-display text-base font-semibold tracking-wider text-[#E9E3D8]">
              FORENSIC LABORATORY
            </h2>
            <p className="text-xs text-[#969BA8]">
              {solvedForensicIds.length} forensic analyses completed across discovered exhibits
            </p>
          </div>
        </div>

        {forensicCandidates.length > 0 && (
          <div
            className="flex flex-wrap gap-1.5"
            role="tablist"
            aria-label="Discovered forensic exhibits"
          >
            {forensicCandidates.map((ev) => {
              const solved = solvedForensicIds.includes(ev.id);
              const selected = activeEvidence?.id === ev.id;
              return (
                <button
                  key={ev.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setSelectedEvidenceId(ev.id)}
                  className={`inline-flex items-center gap-1.5 rounded border px-3 py-1 text-xs ${
                    selected
                      ? 'border-[#B89B65] bg-[#B89B65]/20 text-[#D7BE91]'
                      : 'border-[#252C36] bg-[#101218] text-[#969BA8] hover:text-[#E9E3D8]'
                  }`}
                >
                  {solved && (
                    <CheckCircle2 size={12} className="text-[#527D87]" aria-hidden="true" />
                  )}
                  {ev.name}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {!activeEvidence ? (
        <div className="rounded border border-dashed border-[#252C36] bg-[#101218] p-8 text-center text-xs text-[#969BA8]">
          No discovered exhibits currently require forensic processing. Collect evidence at the
          crime scene first.
        </div>
      ) : (
        <div className="space-y-4">
          {(() => {
            const pType = activeEvidence.forensicPuzzleType;
            if (pType === 'none') {
              return (
                <p className="text-xs text-[#969BA8]">
                  This exhibit requires only standard physical inspection.
                </p>
              );
            }
            const meta = PUZZLE_META[pType];
            const isSolved = solvedForensicIds.includes(activeEvidence.id);

            return (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 rounded border border-[#252C36] bg-[#101218] p-3.5">
                  <div>
                    <span className="inline-flex items-center gap-1.5 font-mono-code text-xs uppercase tracking-wider text-[#527D87]">
                      {meta.icon} {meta.label}
                    </span>
                    <h3 className="mt-1 text-sm font-semibold text-[#E9E3D8]">
                      {activeEvidence.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#969BA8]">{meta.description}</p>
                  </div>
                  {isSolved && (
                    <span className="inline-flex items-center gap-1 rounded border border-[#B89B65]/50 bg-[#B89B65]/15 px-2.5 py-1 text-xs font-semibold text-[#D7BE91]">
                      <Sparkles size={12} aria-hidden="true" /> Analysis Complete
                    </span>
                  )}
                </div>

                {isSolved ? (
                  <div
                    data-testid="forensic-findings-panel"
                    className="space-y-2 rounded-md border border-[#B89B65]/50 bg-[#171D29] p-4"
                  >
                    <h4 className="font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
                      Verified Forensic Findings
                    </h4>
                    <p className="text-sm leading-relaxed text-[#E9E3D8]">
                      {activeEvidence.forensicFindings}
                    </p>
                    {activeEvidence.inspectableDetails.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-[#252C36] pt-2 text-xs text-[#969BA8]">
                        {activeEvidence.inspectableDetails.map((detail) => (
                          <li key={detail.id}>
                            <strong className="text-[#E9E3D8]">{detail.label}:</strong>{' '}
                            {detail.detailText}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <div className="rounded-md border border-[#252C36] bg-[#101218] p-4">
                    {pType === 'uv_scan' && (
                      <UvScanPuzzle evidence={activeEvidence} onComplete={handleSolveActive} />
                    )}
                    {pType === 'fingerprint' && (
                      <FingerprintPuzzle evidence={activeEvidence} onComplete={handleSolveActive} />
                    )}
                    {pType === 'cipher' && (
                      <CipherPuzzle evidence={activeEvidence} onComplete={handleSolveActive} />
                    )}
                    {pType === 'audio_spectrum' && (
                      <AudioSpectrumPuzzle
                        evidence={activeEvidence}
                        onComplete={handleSolveActive}
                      />
                    )}
                    {pType === 'timeline_align' && (
                      <TimelineAlignPuzzle
                        evidence={activeEvidence}
                        onComplete={handleSolveActive}
                      />
                    )}
                    {pType === 'document_compare' && (
                      <DocumentComparePuzzle
                        evidence={activeEvidence}
                        onComplete={handleSolveActive}
                      />
                    )}
                    {pType === 'chemical_trace' && (
                      <ChemicalTracePuzzle
                        evidence={activeEvidence}
                        onComplete={handleSolveActive}
                      />
                    )}
                  </div>
                )}
              </>
            );
          })()}
        </div>
      )}
    </section>
  );
}
