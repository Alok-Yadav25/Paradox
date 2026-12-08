import { useReducedMotion } from '../hooks/useReducedMotion';
import { lazy, Suspense, useState } from 'react';
import {
  CheckCircle2,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { detectWebGL2Support } from '../cinematic/webglCapability';
import type { Evidence, InspectableDetail, QualityPreset } from '../game/core/types';
import { useSettingsStore } from '../stores/useSettingsStore';
import { resolveEvidenceMeshKind, type EvidenceMeshKind } from './evidenceMeshKind';

const LazyEvidenceInspectorCanvas = lazy(() => import('./EvidenceInspectorCanvas'));

export interface EvidenceInspector3DProps {
  evidence: Evidence;
  inspectedDetailIds?: string[];
  onInspectDetail?: (detail: InspectableDetail) => void;
  onCollect?: (evidence: Evidence) => void;
  onClose?: () => void;
  isCollected?: boolean;
  force2D?: boolean;
  qualityPreset?: QualityPreset;
  reducedMotion?: boolean;
  className?: string;
}

function renderEvidenceFallback2D(
  kind: EvidenceMeshKind,
  evidence: Evidence,
  yawDeg: number,
  zoom: number,
) {
  return (
    <div
      data-testid="evidence-inspector-2d"
      data-evidence-kind={kind}
      className="flex h-full min-h-[260px] flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_45%,rgba(184,155,101,0.16),rgba(10,11,15,0.98))] p-6"
    >
      <div
        className="transition-transform"
        style={{
          transform: `scale(${zoom.toFixed(2)}) rotate(${Math.round(yawDeg * 0.25)}deg)`,
        }}
      >
        <svg viewBox="0 0 180 140" width="180" height="140" role="img" aria-label={evidence.name}>
          {kind === 'pocketwatch' && (
            <g>
              <circle cx="90" cy="76" r="42" fill="#171d29" stroke="#b89b65" strokeWidth="4" />
              <circle cx="90" cy="76" r="34" fill="#e9e3d8" />
              <circle cx="90" cy="28" r="8" fill="none" stroke="#b89b65" strokeWidth="3" />
              <line x1="90" y1="76" x2="90" y2="52" stroke="#0a0b0f" strokeWidth="3" />
              <line x1="90" y1="76" x2="110" y2="76" stroke="#8f303b" strokeWidth="2.5" />
            </g>
          )}
          {kind === 'photograph' && (
            <g>
              <rect
                x="30"
                y="25"
                width="120"
                height="90"
                rx="3"
                fill="#281a13"
                stroke="#b89b65"
                strokeWidth="2"
              />
              <rect x="40" y="34" width="100" height="72" fill="#d6cbb8" />
              <path
                d="M 55 95 L 82 65 L 105 84 L 125 68 L 136 95 Z"
                fill="#2a2d36"
                opacity="0.65"
              />
            </g>
          )}
          {kind === 'ledger' && (
            <g>
              <rect
                x="35"
                y="20"
                width="110"
                height="100"
                rx="3"
                fill="#381d22"
                stroke="#b89b65"
                strokeWidth="2"
              />
              <rect x="45" y="26" width="94" height="88" fill="#dfd4be" />
              <line x1="56" y1="44" x2="128" y2="44" stroke="#7a6c55" strokeWidth="2" />
              <line x1="56" y1="60" x2="128" y2="60" stroke="#7a6c55" strokeWidth="2" />
              <line x1="56" y1="76" x2="112" y2="76" stroke="#8f303b" strokeWidth="2" />
            </g>
          )}
          {kind === 'cassette' && (
            <g>
              <rect
                x="26"
                y="34"
                width="128"
                height="74"
                rx="5"
                fill="#171d29"
                stroke="#527d87"
                strokeWidth="2"
              />
              <circle cx="62" cy="70" r="14" fill="#0a0b0f" stroke="#b89b65" strokeWidth="2" />
              <circle cx="118" cy="70" r="14" fill="#0a0b0f" stroke="#b89b65" strokeWidth="2" />
              <rect x="52" y="90" width="76" height="10" fill="#252c36" />
            </g>
          )}
          {kind === 'keycard' && (
            <g>
              <rect
                x="28"
                y="36"
                width="124"
                height="70"
                rx="6"
                fill="#1b2634"
                stroke="#527d87"
                strokeWidth="2"
              />
              <rect x="28" y="48" width="124" height="12" fill="#0a0b0f" />
              <rect x="44" y="72" width="22" height="16" rx="2" fill="#b89b65" />
            </g>
          )}
          {kind === 'vial' && (
            <g>
              <rect
                x="70"
                y="32"
                width="40"
                height="82"
                rx="10"
                fill="#1c2f3a"
                stroke="#527d87"
                strokeWidth="2.5"
              />
              <rect x="74" y="72" width="32" height="38" rx="6" fill="#8f303b" opacity="0.85" />
              <rect x="74" y="20" width="32" height="12" rx="2" fill="#755a41" />
            </g>
          )}
          {kind === 'document' && (
            <g>
              <rect
                x="42"
                y="18"
                width="96"
                height="106"
                rx="2"
                fill="#dfd4be"
                stroke="#b89b65"
                strokeWidth="2"
              />
              <line x1="56" y1="40" x2="124" y2="40" stroke="#5c5140" strokeWidth="2" />
              <line x1="56" y1="56" x2="124" y2="56" stroke="#5c5140" strokeWidth="2" />
              <line x1="56" y1="72" x2="108" y2="72" stroke="#5c5140" strokeWidth="2" />
              <circle cx="114" cy="96" r="10" fill="#8f303b" />
            </g>
          )}
        </svg>
      </div>
      <p className="mt-2 font-mono-code text-[11px] uppercase tracking-widest text-[#969ba8]">
        Angle {yawDeg}° • Zoom {zoom.toFixed(1)}×
      </p>
    </div>
  );
}

export function EvidenceInspector3D({
  evidence,
  inspectedDetailIds = [],
  onInspectDetail,
  onCollect,
  onClose,
  isCollected = false,
  force2D = false,
  qualityPreset: qualityProp,
  reducedMotion: reducedMotionProp,
  className = '',
}: EvidenceInspector3DProps) {
  const storeQuality = useSettingsStore((s) => s.qualityPreset);
  const storeReducedMotion = useSettingsStore((s) => s.reducedMotion);
  const qualityPreset = qualityProp ?? storeQuality;
  const { reducedMotion: effectiveReducedMotion } = useReducedMotion();
  const reducedMotion = reducedMotionProp ?? (effectiveReducedMotion || storeReducedMotion);

  const [webglAvailable] = useState(() => detectWebGL2Support());
  const [yawDeg, setYawDeg] = useState(15);
  const [pitchDeg, setPitchDeg] = useState(-10);
  const [zoom, setZoom] = useState(1);
  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(
    evidence.inspectableDetails[0]?.id ?? null,
  );

  const meshKind = resolveEvidenceMeshKind(evidence);
  const activeDetail =
    evidence.inspectableDetails.find((d) => d.id === selectedDetailId) ??
    evidence.inspectableDetails[0] ??
    null;

  const handleSelectDetail = (detail: InspectableDetail) => {
    setSelectedDetailId(detail.id);
    onInspectDetail?.(detail);
  };

  return (
    <section
      aria-label={`Evidence Inspector: ${evidence.name}`}
      data-testid="evidence-inspector-3d"
      className={`noir-panel-brass flex flex-col overflow-hidden bg-[#0a0b0f]/95 text-[#e9e3d8] ${className}`}
    >
      {/* Header */}
      <header className="flex items-start justify-between gap-3 border-b border-[#252c36] bg-[#101218] px-4 py-3">
        <div>
          <span className="font-mono-code text-[10px] uppercase tracking-[0.22em] text-[#b89b65]">
            {evidence.category} • {evidence.provenance}
          </span>
          <h3 className="font-display text-lg text-[#e9e3d8]">{evidence.name}</h3>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close evidence inspector"
            className="rounded border border-[#252c36] p-1.5 text-[#969ba8] hover:border-[#b89b65] hover:text-[#e9e3d8]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-5">
        {/* 3D / 2D Inspection Stage */}
        <div className="flex flex-col border-b border-[#252c36] lg:col-span-3 lg:border-b-0 lg:border-r">
          <div className="relative isolate z-0 h-[260px] sm:h-[320px] w-full overflow-hidden">
            {!force2D && webglAvailable ? (
              <Suspense fallback={renderEvidenceFallback2D(meshKind, evidence, yawDeg, zoom)}>
                <LazyEvidenceInspectorCanvas
                  evidence={evidence}
                  meshKind={meshKind}
                  yawDeg={yawDeg}
                  pitchDeg={pitchDeg}
                  zoom={zoom}
                  inspectedDetailIds={inspectedDetailIds}
                  selectedDetailId={selectedDetailId}
                  onSelectDetail={handleSelectDetail}
                  qualityPreset={qualityPreset}
                  reducedMotion={reducedMotion}
                />
              </Suspense>
            ) : (
              renderEvidenceFallback2D(meshKind, evidence, yawDeg, zoom)
            )}
          </div>

          {/* Accessible Rotate / Zoom Toolbar */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-[#252c36] bg-[#101218]/90 px-3 py-2">
            <button
              type="button"
              onClick={() => setYawDeg((prev) => prev - 30)}
              aria-label="Rotate Left"
              className="inline-flex items-center gap-1 rounded border border-[#252c36] bg-[#171d29] px-2 py-1 text-xs hover:border-[#b89b65]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Rotate Left
            </button>
            <button
              type="button"
              onClick={() => setYawDeg((prev) => prev + 30)}
              aria-label="Rotate Right"
              className="inline-flex items-center gap-1 rounded border border-[#252c36] bg-[#171d29] px-2 py-1 text-xs hover:border-[#b89b65]"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              Rotate Right
            </button>
            <button
              type="button"
              onClick={() => setZoom((prev) => Math.min(2, Number((prev + 0.2).toFixed(2))))}
              aria-label="Zoom In"
              className="inline-flex items-center gap-1 rounded border border-[#252c36] bg-[#171d29] px-2 py-1 text-xs hover:border-[#b89b65]"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              Zoom In
            </button>
            <button
              type="button"
              onClick={() => setZoom((prev) => Math.max(0.6, Number((prev - 0.2).toFixed(2))))}
              aria-label="Zoom Out"
              className="inline-flex items-center gap-1 rounded border border-[#252c36] bg-[#171d29] px-2 py-1 text-xs hover:border-[#b89b65]"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
              Zoom Out
            </button>
            <button
              type="button"
              onClick={() => {
                setYawDeg(15);
                setPitchDeg(-10);
                setZoom(1);
              }}
              className="rounded border border-[#252c36] px-2 py-1 text-xs text-[#969ba8] hover:text-[#e9e3d8]"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Evidence Description, Inspectable Details & Collect Action */}
        <div className="flex flex-col justify-between gap-4 bg-[#101218] p-4 lg:col-span-2">
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-[#e9e3d8]/90">{evidence.description}</p>

            <div>
              <h4 className="font-mono-code text-[11px] uppercase tracking-[0.18em] text-[#b89b65]">
                Inspectable Details ({evidence.inspectableDetails.length})
              </h4>

              <div className="mt-2 space-y-2">
                {evidence.inspectableDetails.length === 0 ? (
                  <p className="text-xs text-[#969ba8]">No micro-anomalies tagged on this item.</p>
                ) : (
                  evidence.inspectableDetails.map((detail) => {
                    const inspected = inspectedDetailIds.includes(detail.id);
                    const selected = activeDetail?.id === detail.id;
                    return (
                      <button
                        key={detail.id}
                        type="button"
                        onClick={() => handleSelectDetail(detail)}
                        aria-pressed={selected}
                        className={`flex w-full items-center justify-between rounded border px-3 py-2 text-left text-xs transition-colors ${
                          selected
                            ? 'border-[#d7be91] bg-[#b89b65]/20 text-[#fff0b3]'
                            : 'border-[#252c36] bg-[#171d29] text-[#e9e3d8] hover:border-[#b89b65]/60'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Search className="h-3.5 w-3.5 text-[#b89b65]" aria-hidden="true" />
                          {detail.label}
                        </span>
                        {inspected && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#5d8a6b]" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              {activeDetail && (
                <div className="mt-3 rounded border border-[#252c36] bg-[#0a0b0f] p-3 text-xs text-[#969ba8]">
                  <p className="font-medium text-[#d7be91]">{activeDetail.label}</p>
                  <p className="mt-1 leading-relaxed">{activeDetail.detailText}</p>
                </div>
              )}
            </div>
          </div>

          {onCollect && (
            <button
              type="button"
              onClick={() => onCollect(evidence)}
              className="inline-flex w-full items-center justify-center gap-2 rounded border border-[#b89b65] bg-[#b89b65]/20 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#d7be91] hover:bg-[#b89b65]/30"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {isCollected ? 'Logged in Evidence Dossier' : 'Collect & Log Evidence'}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
