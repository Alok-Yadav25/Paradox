import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FlaskConical,
  Pin,
  PinOff,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { audioEngine } from '../audio';
import type { EvidenceCategory, GroundTruth } from '../game/core/types';
import { useGameStore } from '../stores/useGameStore';
import {
  EVIDENCE_CATEGORY_LABELS,
  getEvidenceDeductionStatus,
  type EvidenceVerificationTag,
} from './types';

export interface EvidenceCollectionDrawerProps {
  caseDef?: GroundTruth;
  onInspect3D?: (evidenceId: string) => void;
  onOpenForensicLab?: (evidenceId: string) => void;
  evidenceTags?: Record<string, EvidenceVerificationTag>;
  onChangeEvidenceTag?: (evidenceId: string, tag: EvidenceVerificationTag) => void;
  className?: string;
}

const CATEGORY_BADGE_COLORS: Record<EvidenceCategory, string> = {
  physical: '#B89B65',
  document: '#D7BE91',
  digital: '#527D87',
  forensic: '#6DA6B3',
  biological: '#8F303B',
  audio: '#9D88B8',
  financial: '#C49A52',
  personal: '#969BA8',
};

export function EvidenceCollectionDrawer({
  caseDef: propCase,
  onInspect3D,
  onOpenForensicLab,
  evidenceTags: controlledTags,
  onChangeEvidenceTag,
  className = '',
}: EvidenceCollectionDrawerProps): React.ReactElement {
  const storeCase = useGameStore((s) => s.activeCase);
  const discoveredEvidenceIds = useGameStore((s) => s.discoveredEvidenceIds);
  const inspectedEvidenceIds = useGameStore((s) => s.inspectedEvidenceIds);
  const solvedForensicIds = useGameStore((s) => s.solvedForensicIds);
  const pinnedEvidenceIds = useGameStore((s) => s.pinnedEvidenceIds);
  const unlockedDeductionIds = useGameStore((s) => s.unlockedDeductionIds);
  const togglePinEvidence = useGameStore((s) => s.togglePinEvidence);
  const inspectEvidence = useGameStore((s) => s.inspectEvidence);

  const activeCase = propCase ?? storeCase;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<EvidenceCategory | 'all'>('all');
  const [localTags, setLocalTags] = useState<Record<string, EvidenceVerificationTag>>({});

  const tagsMap = controlledTags ?? localTags;

  const setTag = (evidenceId: string, nextTag: EvidenceVerificationTag) => {
    if (onChangeEvidenceTag) {
      onChangeEvidenceTag(evidenceId, nextTag);
    } else {
      setLocalTags((prev) => ({ ...prev, [evidenceId]: nextTag }));
    }
    audioEngine.playSfx('ui_select');
  };

  const discoveredEvidence = useMemo(() => {
    if (!activeCase) return [];
    const discoveredSet = new Set(discoveredEvidenceIds);
    const q = searchQuery.trim().toLowerCase();
    return activeCase.evidence.filter((ev) => {
      if (!discoveredSet.has(ev.id)) return false;
      if (selectedCategory !== 'all' && ev.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q) ||
        ev.provenance.toLowerCase().includes(q)
      );
    });
  }, [activeCase, discoveredEvidenceIds, selectedCategory, searchQuery]);

  if (!activeCase) {
    return (
      <section className={`noir-panel p-6 text-center text-[#969BA8] ${className}`}>
        Load an active investigation case to review collected evidence.
      </section>
    );
  }

  const remainingCount = Math.max(0, activeCase.evidence.length - discoveredEvidenceIds.length);

  return (
    <section
      aria-label="Evidence Collection Drawer"
      className={`noir-panel flex flex-col gap-4 p-4 ${className}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252C36] pb-3">
        <div>
          <h2 className="font-display text-sm font-semibold tracking-wider text-[#E9E3D8]">
            EVIDENCE COLLECTION ({discoveredEvidenceIds.length}/{activeCase.evidence.length})
          </h2>
          <p className="text-xs text-[#969BA8]">
            {remainingCount === 0
              ? 'All case exhibits logged.'
              : `${remainingCount} uncollected lead${remainingCount === 1 ? '' : 's'} remaining across locations.`}
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            size={13}
            className="pointer-events-none absolute left-2.5 top-2.5 text-[#969BA8]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search evidence..."
            aria-label="Search discovered evidence"
            className="w-full rounded border border-[#252C36] bg-[#0A0B0F] py-1.5 pl-8 pr-2.5 text-xs text-[#E9E3D8]"
          />
        </div>
      </header>

      {/* Category Filter Bar */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Evidence category filter">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          aria-pressed={selectedCategory === 'all'}
          className={`rounded px-2.5 py-1 text-xs ${
            selectedCategory === 'all'
              ? 'bg-[#B89B65]/25 text-[#D7BE91] ring-1 ring-[#B89B65]/50'
              : 'bg-[#171D29] text-[#969BA8] hover:text-[#E9E3D8]'
          }`}
        >
          All
        </button>
        {(Object.keys(EVIDENCE_CATEGORY_LABELS) as EvidenceCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            aria-pressed={selectedCategory === cat}
            className={`rounded px-2.5 py-1 text-xs ${
              selectedCategory === cat
                ? 'bg-[#B89B65]/25 text-[#D7BE91] ring-1 ring-[#B89B65]/50'
                : 'bg-[#171D29] text-[#969BA8] hover:text-[#E9E3D8]'
            }`}
          >
            {EVIDENCE_CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Evidence Cards */}
      {discoveredEvidence.length === 0 ? (
        <div className="rounded border border-dashed border-[#252C36] bg-[#101218] p-6 text-center text-xs text-[#969BA8]">
          {discoveredEvidenceIds.length === 0
            ? 'No physical or documentary exhibits collected yet. Examine crime scene hotspots to log evidence.'
            : 'No discovered exhibits match your current search or category filter.'}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {discoveredEvidence.map((ev) => {
            const isInspected = inspectedEvidenceIds.includes(ev.id);
            const isForensicSolved = solvedForensicIds.includes(ev.id);
            const isPinned = pinnedEvidenceIds.includes(ev.id);
            const playerTag = tagsMap[ev.id] ?? 'unreviewed';
            const deductionStatus = getEvidenceDeductionStatus(
              ev,
              activeCase,
              unlockedDeductionIds,
            );
            const effectiveVerified =
              playerTag === 'verified' || deductionStatus === 'verified_by_deduction';
            const effectiveMisleading =
              playerTag === 'misleading' || deductionStatus === 'disproved_by_deduction';
            const catColor = CATEGORY_BADGE_COLORS[ev.category];

            return (
              <article
                key={ev.id}
                data-testid={`evidence-card-${ev.id}`}
                className="flex flex-col justify-between rounded-md border border-[#252C36] bg-[#101218] p-3.5"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                      style={{
                        borderColor: `${catColor}66`,
                        backgroundColor: `${catColor}1A`,
                        color: catColor,
                      }}
                    >
                      {EVIDENCE_CATEGORY_LABELS[ev.category]}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {effectiveVerified && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#527D87]/25 px-2 py-0.5 text-[10px] font-semibold text-[#95C6D1]">
                          <ShieldCheck size={11} aria-hidden="true" /> Verified
                        </span>
                      )}
                      {effectiveMisleading && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#8F303B]/25 px-2 py-0.5 text-[10px] font-semibold text-[#F2A3AC]">
                          <ShieldAlert size={11} aria-hidden="true" /> Misleading
                        </span>
                      )}
                      {isInspected && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#171D29] px-1.5 py-0.5 text-[10px] text-[#D7BE91]">
                          <CheckCircle2 size={10} aria-hidden="true" /> Inspected
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="mt-2 text-sm font-semibold text-[#E9E3D8]">{ev.name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#969BA8]">{ev.description}</p>
                  <p className="mt-1.5 text-[11px] text-[#969BA8]/80">
                    <span className="text-[#D7BE91]">Provenance:</span> {ev.provenance}
                  </p>

                  {isForensicSolved && (
                    <div className="mt-2 rounded border border-[#B89B65]/40 bg-[#B89B65]/10 p-2 text-xs text-[#E9E3D8]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#D7BE91]">
                        <Sparkles size={12} aria-hidden="true" /> Forensic Finding:
                      </span>{' '}
                      {ev.forensicFindings}
                    </div>
                  )}
                </div>

                {/* Actions & Player Marking Controls */}
                <div className="mt-3 space-y-2 border-t border-[#252C36]/80 pt-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        inspectEvidence(ev.id);
                        onInspect3D?.(ev.id);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-[#252C36] bg-[#171D29] px-2.5 py-1 text-xs text-[#E9E3D8] hover:border-[#B89B65]"
                    >
                      <Eye size={12} aria-hidden="true" /> Inspect 3D
                    </button>

                    {ev.forensicPuzzleType !== 'none' && (
                      <button
                        type="button"
                        onClick={() => onOpenForensicLab?.(ev.id)}
                        className="inline-flex items-center gap-1 rounded border border-[#527D87]/60 bg-[#527D87]/20 px-2.5 py-1 text-xs text-[#95C6D1] hover:bg-[#527D87]/30"
                      >
                        <FlaskConical size={12} aria-hidden="true" />{' '}
                        {isForensicSolved ? 'Review Lab' : 'Forensic Lab'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        togglePinEvidence(ev.id);
                        audioEngine.playSfx('ui_select');
                      }}
                      aria-pressed={isPinned}
                      className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs ${
                        isPinned
                          ? 'border-[#B89B65] bg-[#B89B65]/20 text-[#D7BE91]'
                          : 'border-[#252C36] bg-[#171D29] text-[#969BA8] hover:text-[#E9E3D8]'
                      }`}
                    >
                      {isPinned ? (
                        <>
                          <PinOff size={12} aria-hidden="true" /> Unpin
                        </>
                      ) : (
                        <>
                          <Pin size={12} aria-hidden="true" /> Pin
                        </>
                      )}
                    </button>
                  </div>

                  {/* Player-Controlled Reliability Marking (never auto-leaks isMisleading) */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-[#969BA8]">Assessment:</span>
                    <button
                      type="button"
                      onClick={() =>
                        setTag(ev.id, playerTag === 'verified' ? 'unreviewed' : 'verified')
                      }
                      aria-pressed={playerTag === 'verified'}
                      className={`rounded px-2 py-0.5 ${
                        playerTag === 'verified'
                          ? 'bg-[#527D87]/30 text-[#95C6D1]'
                          : 'bg-[#171D29] text-[#969BA8] hover:text-[#E9E3D8]'
                      }`}
                    >
                      Mark Verified
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setTag(ev.id, playerTag === 'misleading' ? 'unreviewed' : 'misleading')
                      }
                      aria-pressed={playerTag === 'misleading'}
                      className={`rounded px-2 py-0.5 ${
                        playerTag === 'misleading'
                          ? 'bg-[#8F303B]/30 text-[#F2A3AC]'
                          : 'bg-[#171D29] text-[#969BA8] hover:text-[#E9E3D8]'
                      }`}
                    >
                      Flag Misleading
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
