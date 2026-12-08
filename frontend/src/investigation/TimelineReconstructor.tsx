import React, { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  Clock,
  Columns2,
  GripVertical,
  MapPin,
  Plus,
  RotateCcw,
  ShieldAlert,
  UserRound,
} from 'lucide-react';
import { audioEngine } from '../audio';
import type { GroundTruth, Testimony } from '../game/core/types';
import { evaluateTimelineOrder } from '../game/deductions';
import { useGameStore } from '../stores/useGameStore';
import {
  computeTimelineGaps,
  findTestimonyOverlaps,
  getVisibleTimelineEvents,
  parseTimeToMinutes,
  TIMELINE_STATUS_TAGS,
  type TimelineStatusTag,
} from './types';

export interface TimelineReconstructorProps {
  caseDef?: GroundTruth;
  className?: string;
}

export interface TimelineCardItem {
  id: string;
  sourceType: 'event' | 'claim';
  refId: string;
  timestamp: string;
  title: string;
  description: string;
  locationId: string;
  participantIds: string[];
  canonicalOrderIndex?: number;
  statusTag: TimelineStatusTag;
}

export interface TimelineValidationFeedback {
  isValidOrder: boolean;
  checkedCount: number;
  outOfOrderIds: string[];
  untaggedClaimWarnings: string[];
  summary: string;
}

const STATUS_STYLE: Record<
  TimelineStatusTag,
  { border: string; bg: string; text: string; symbol: string }
> = {
  Confirmed: {
    border: '#B89B65',
    bg: 'rgba(184, 155, 101, 0.16)',
    text: '#D7BE91',
    symbol: '◆',
  },
  Claimed: {
    border: '#527D87',
    bg: 'rgba(82, 125, 135, 0.18)',
    text: '#95C6D1',
    symbol: '○',
  },
  Estimated: {
    border: '#969BA8',
    bg: 'rgba(150, 155, 168, 0.15)',
    text: '#C7CCD6',
    symbol: '≈',
  },
  Disputed: {
    border: '#8F303B',
    bg: 'rgba(143, 48, 59, 0.22)',
    text: '#F2A3AC',
    symbol: '⚡',
  },
  Unknown: {
    border: '#252C36',
    bg: 'rgba(37, 44, 54, 0.45)',
    text: '#969BA8',
    symbol: '?',
  },
};

interface ScopedTimelineState {
  caseId: string | null;
  orderIds: string[];
  customClaims: TimelineCardItem[];
  tagOverrides: Record<string, TimelineStatusTag>;
  compareIds: string[];
}

function createEmptyTimelineState(caseId: string | null): ScopedTimelineState {
  return {
    caseId,
    orderIds: [],
    customClaims: [],
    tagOverrides: {},
    compareIds: [],
  };
}

export function TimelineReconstructor({
  caseDef: propCase,
  className = '',
}: TimelineReconstructorProps): React.ReactElement {
  const storeCase = useGameStore((s) => s.activeCase);
  const discoveredEvidenceIds = useGameStore((s) => s.discoveredEvidenceIds);
  const discoveredFactIds = useGameStore((s) => s.discoveredFactIds);
  const characterStates = useGameStore((s) => s.characterStates);
  const activeCase = propCase ?? storeCase;

  const disclosedByChar = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const [id, state] of Object.entries(characterStates)) {
      out[id] = state.disclosedFactIds;
    }
    return out;
  }, [characterStates]);

  const visibleCanonicalEvents = useMemo(() => {
    if (!activeCase) return [];
    return getVisibleTimelineEvents(
      activeCase,
      discoveredEvidenceIds,
      discoveredFactIds,
      disclosedByChar,
    );
  }, [activeCase, discoveredEvidenceIds, discoveredFactIds, disclosedByChar]);

  const activeCaseId = activeCase?.caseId ?? null;
  const timelineState = useGameStore((s) => s.timelineProgress);
  const updateTimelineProgress = useGameStore((s) => s.updateTimelineProgress);
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [validationState, setValidationState] = useState<{
    caseId: string | null;
    feedback: TimelineValidationFeedback | null;
  }>({ caseId: activeCaseId, feedback: null });

  const validation = validationState.caseId === activeCaseId ? validationState.feedback : null;
  const setValidation = useCallback(
    (feedback: TimelineValidationFeedback | null) => {
      setValidationState({ caseId: activeCaseId, feedback });
    },
    [activeCaseId],
  );

  const scopedState = useMemo(
    () =>
      timelineState.caseId === activeCaseId
        ? timelineState
        : createEmptyTimelineState(activeCaseId),
    [timelineState, activeCaseId],
  );

  const updateScopedTimeline = useCallback(
    (updater: (base: ScopedTimelineState) => ScopedTimelineState) => {
      const prev = useGameStore.getState().timelineProgress;
      const base = prev.caseId === activeCaseId ? prev : createEmptyTimelineState(activeCaseId);
      updateTimelineProgress(updater(base));
    },
    [activeCaseId, updateTimelineProgress],
  );

  const cards = useMemo<TimelineCardItem[]>(() => {
    if (!activeCase) return [];
    const baseMap = new Map<string, TimelineCardItem>();

    for (const evt of visibleCanonicalEvents) {
      const cardId = `tl-evt-${evt.id}`;
      baseMap.set(cardId, {
        id: cardId,
        sourceType: 'event',
        refId: evt.id,
        timestamp: evt.timestamp,
        title: evt.title,
        description: evt.description,
        locationId: evt.locationId,
        participantIds: evt.participantIds,
        canonicalOrderIndex: evt.orderIndex,
        statusTag:
          scopedState.tagOverrides[cardId] ??
          (evt.visibility === 'public' ? 'Confirmed' : 'Estimated'),
      });
    }

    for (const claim of scopedState.customClaims) {
      baseMap.set(claim.id, {
        ...claim,
        statusTag: scopedState.tagOverrides[claim.id] ?? claim.statusTag,
      });
    }

    const ordered: TimelineCardItem[] = [];
    const seen = new Set<string>();
    for (const id of scopedState.orderIds) {
      const item = baseMap.get(id);
      if (item) {
        ordered.push(item);
        seen.add(id);
      }
    }
    for (const item of baseMap.values()) {
      if (!seen.has(item.id)) {
        ordered.push(item);
      }
    }
    return ordered;
  }, [activeCase, visibleCanonicalEvents, scopedState]);

  const compareIds = useMemo(() => {
    if (!activeCase) return [];
    return scopedState.compareIds.length > 0
      ? scopedState.compareIds
      : activeCase.characters.slice(0, 2).map((c) => c.id);
  }, [activeCase, scopedState.compareIds]);

  const gaps = useMemo(() => {
    if (!activeCase) return [];
    return computeTimelineGaps(cards, activeCase.victim.timeOfDeathWindow);
  }, [activeCase, cards]);

  const overlapFindings = useMemo(() => {
    if (!activeCase) return [];
    return findTestimonyOverlaps(activeCase, activeCase.testimonies, discoveredEvidenceIds);
  }, [activeCase, discoveredEvidenceIds]);

  const moveCard = useCallback(
    (index: number, delta: -1 | 1) => {
      const currentIds = cards.map((c) => c.id);
      const targetIndex = index + delta;
      if (targetIndex < 0 || targetIndex >= currentIds.length) return;
      const nextIds = [...currentIds];
      const [moved] = nextIds.splice(index, 1);
      nextIds.splice(targetIndex, 0, moved);
      updateScopedTimeline((base) => ({ ...base, orderIds: nextIds }));
      setValidation(null);
      audioEngine.playSfx('ui_select');
    },
    [cards, updateScopedTimeline, setValidation],
  );

  const handleDropOnCard = useCallback(
    (targetIndex: number) => {
      if (!draggedCardId) return;
      const currentIds = cards.map((c) => c.id);
      const fromIndex = currentIds.indexOf(draggedCardId);
      if (fromIndex !== -1 && fromIndex !== targetIndex) {
        const nextIds = [...currentIds];
        const [moved] = nextIds.splice(fromIndex, 1);
        nextIds.splice(targetIndex, 0, moved);
        updateScopedTimeline((base) => ({ ...base, orderIds: nextIds }));
        setValidation(null);
      }
      setDraggedCardId(null);
    },
    [draggedCardId, cards, updateScopedTimeline, setValidation],
  );

  const updateCardTag = useCallback(
    (cardId: string, statusTag: TimelineStatusTag) => {
      updateScopedTimeline((base) => ({
        ...base,
        tagOverrides: { ...base.tagOverrides, [cardId]: statusTag },
      }));
      setValidation(null);
      audioEngine.playSfx('ui_select');
    },
    [updateScopedTimeline, setValidation],
  );

  const addTestimonyClaimCard = useCallback(
    (testimony: Testimony) => {
      if (!activeCase) return;
      const cardId = `tl-claim-${testimony.id}`;
      if (cards.some((c) => c.id === cardId)) return;
      const charName =
        activeCase.characters.find((c) => c.id === testimony.characterId)?.name ??
        testimony.characterId;
      const nextCard: TimelineCardItem = {
        id: cardId,
        sourceType: 'claim',
        refId: testimony.id,
        timestamp: testimony.claimedTimeWindow.start,
        title: `${charName}'s Claim (${testimony.claimedTimeWindow.start}–${testimony.claimedTimeWindow.end})`,
        description: testimony.statement,
        locationId: testimony.claimedLocationId,
        participantIds: [testimony.characterId],
        statusTag: 'Claimed',
      };
      updateScopedTimeline((base) => ({
        ...base,
        customClaims: [...base.customClaims, nextCard],
        orderIds: [...cards.map((c) => c.id), cardId],
      }));
      setValidation(null);
      audioEngine.playSfx('paper_rustle');
    },
    [activeCase, cards, updateScopedTimeline, setValidation],
  );

  const handleSortByTimestamp = useCallback(() => {
    const sortedIds = [...cards]
      .sort((a, b) => {
        const ma = parseTimeToMinutes(a.timestamp) ?? 0;
        const mb = parseTimeToMinutes(b.timestamp) ?? 0;
        return ma - mb;
      })
      .map((c) => c.id);
    updateScopedTimeline((base) => ({ ...base, orderIds: sortedIds }));
    setValidation(null);
  }, [cards, updateScopedTimeline, setValidation]);

  const handleValidateSequence = useCallback(() => {
    if (!activeCase) return;
    const visibleCards = cards.filter((c) => c.sourceType === 'event');
    const engineResult = evaluateTimelineOrder(
      activeCase,
      visibleCards.map((c) => c.refId),
      discoveredEvidenceIds,
    );

    const outOfOrderIds: string[] = engineResult.misplacedEventIds.map(
      (refId) => `tl-evt-${refId}`,
    );

    // Also check timestamp inversion between adjacent non-disputed cards
    for (let i = 0; i < cards.length - 1; i++) {
      if (cards[i].statusTag === 'Disputed' || cards[i + 1].statusTag === 'Disputed') continue;
      const m1 = parseTimeToMinutes(cards[i].timestamp);
      const m2 = parseTimeToMinutes(cards[i + 1].timestamp);
      if (m1 !== null && m2 !== null && m1 > m2 && !outOfOrderIds.includes(cards[i + 1].id)) {
        outOfOrderIds.push(cards[i + 1].id);
      }
    }

    const conflictedTestimonyIds = new Set(engineResult.alibiConflicts.map((c) => c.testimonyId));
    const untaggedClaimWarnings: string[] = [];
    for (const card of cards) {
      if (card.sourceType !== 'claim') continue;
      if (conflictedTestimonyIds.has(card.refId) && card.statusTag !== 'Disputed') {
        untaggedClaimWarnings.push(
          `${card.title} conflicts with discovered evidence — consider tagging it Disputed.`,
        );
      }
    }

    const isValidOrder = outOfOrderIds.length === 0;
    const criticalGapCount = gaps.filter((g) => g.overlapsCriticalWindow).length;
    const summaryParts: string[] = [];
    if (isValidOrder) {
      summaryParts.push(
        `Verified ${visibleCards.length} known event${visibleCards.length === 1 ? '' : 's'} in consistent chronological order (${engineResult.accuracyScore}% accuracy).`,
      );
    } else {
      summaryParts.push(
        `Detected ${outOfOrderIds.length} chronological ordering conflict${outOfOrderIds.length === 1 ? '' : 's'} (${engineResult.accuracyScore}% accuracy).`,
      );
    }
    if (criticalGapCount > 0) {
      summaryParts.push(
        `${criticalGapCount} unaccounted time gap overlaps the critical incident window (${activeCase.victim.timeOfDeathWindow.earliest}–${activeCase.victim.timeOfDeathWindow.latest}).`,
      );
    }
    if (untaggedClaimWarnings.length > 0) {
      summaryParts.push(`${untaggedClaimWarnings.length} claimed alibi warranting dispute review.`);
    }

    setValidation({
      isValidOrder,
      checkedCount: visibleCards.length,
      outOfOrderIds,
      untaggedClaimWarnings,
      summary: summaryParts.join(' '),
    });
    audioEngine.playSfx(isValidOrder ? 'evidence_discovery' : 'contradiction_sting');
  }, [activeCase, cards, discoveredEvidenceIds, gaps, setValidation]);

  if (!activeCase) {
    return (
      <section className={`noir-panel p-6 text-center text-[#969BA8] ${className}`}>
        Load an active investigation case to reconstruct the timeline.
      </section>
    );
  }

  const getCharName = (id: string) => {
    if (id === activeCase.victim.id) return activeCase.victim.name;
    return activeCase.characters.find((c) => c.id === id)?.name ?? id;
  };

  const getLocName = (id: string) => activeCase.locations.find((l) => l.id === id)?.name ?? id;

  const toggleCompareSuspect = (charId: string) => {
    const nextCompare = compareIds.includes(charId)
      ? compareIds.filter((id) => id !== charId)
      : [...compareIds.slice(-2), charId];
    updateScopedTimeline((base) => ({ ...base, compareIds: nextCompare }));
  };

  return (
    <section
      aria-label="Timeline Reconstructor"
      className={`noir-panel flex flex-col gap-5 p-5 ${className}`}
    >
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252C36] pb-4">
        <div className="flex items-center gap-3">
          <CalendarClock size={20} className="text-[#B89B65]" aria-hidden="true" />
          <div>
            <h2 className="font-display text-base font-semibold tracking-wider text-[#E9E3D8]">
              TIMELINE RECONSTRUCTOR
            </h2>
            <p className="text-xs text-[#969BA8]">
              Victim Window: {activeCase.victim.timeOfDeathWindow.earliest} –{' '}
              {activeCase.victim.timeOfDeathWindow.latest} · Last Seen:{' '}
              {activeCase.victim.lastSeenAt} ({getLocName(activeCase.victim.lastSeenLocationId)})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSortByTimestamp}
            className="inline-flex items-center gap-1.5 rounded border border-[#252C36] bg-[#171D29] px-3 py-1.5 text-xs text-[#E9E3D8] hover:border-[#B89B65]"
          >
            <RotateCcw size={13} aria-hidden="true" /> Sort by Time
          </button>
          <button
            type="button"
            onClick={handleValidateSequence}
            className="inline-flex items-center gap-1.5 rounded border border-[#B89B65] bg-[#B89B65]/20 px-3.5 py-1.5 text-xs font-semibold text-[#D7BE91] hover:bg-[#B89B65]/30"
          >
            <CheckCircle2 size={14} aria-hidden="true" /> Validate Sequence
          </button>
        </div>
      </header>

      {/* Validation Banner */}
      {validation && (
        <div
          role="status"
          className="rounded-md border px-4 py-3 text-xs"
          style={{
            borderColor: validation.isValidOrder ? '#527D87' : '#8F303B',
            backgroundColor: validation.isValidOrder
              ? 'rgba(82, 125, 135, 0.14)'
              : 'rgba(143, 48, 59, 0.16)',
          }}
        >
          <p className="font-semibold text-[#E9E3D8]">{validation.summary}</p>
          {validation.untaggedClaimWarnings.map((warn) => (
            <p key={warn} className="mt-1 text-[#F2A3AC]">
              • {warn}
            </p>
          ))}
        </div>
      )}

      {/* Chronological Event Cards + Gap Alerts */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              Chronological Sequence ({cards.length} Cards)
            </h3>
            <span className="text-[11px] text-[#969BA8]">
              Drag cards or use Move Up / Move Down
            </span>
          </div>

          <ol className="space-y-2.5" aria-label="Ordered timeline events">
            {cards.map((card, index) => {
              const style = STATUS_STYLE[card.statusTag];
              const isOutOfOrder = validation?.outOfOrderIds.includes(card.id) ?? false;
              const gapAfter = gaps.find((g) => g.id.startsWith(`gap-${card.id}-`));

              return (
                <React.Fragment key={card.id}>
                  <li
                    draggable
                    onDragStart={() => setDraggedCardId(card.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropOnCard(index)}
                    data-testid={`timeline-card-${card.refId}`}
                    className="rounded-md border bg-[#101218] p-3.5 transition-colors"
                    style={{
                      borderColor: isOutOfOrder ? '#8F303B' : style.border,
                      boxShadow: isOutOfOrder ? '0 0 0 1px #8F303B' : undefined,
                    }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <GripVertical
                          size={15}
                          className="cursor-grab text-[#969BA8]"
                          aria-hidden="true"
                        />
                        <span className="font-mono-code rounded bg-[#171D29] px-2 py-0.5 text-xs font-semibold text-[#D7BE91]">
                          {card.timestamp}
                        </span>
                        <span
                          className="rounded border px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            borderColor: style.border,
                            backgroundColor: style.bg,
                            color: style.text,
                          }}
                        >
                          {style.symbol} {card.statusTag}
                        </span>
                        {isOutOfOrder && (
                          <span className="inline-flex items-center gap-1 rounded bg-[#8F303B]/30 px-2 py-0.5 text-[10px] font-semibold text-[#F2A3AC]">
                            <AlertTriangle size={11} aria-hidden="true" /> Sequence Conflict
                          </span>
                        )}
                      </div>

                      {/* Accessible Keyboard Reorder Controls */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveCard(index, -1)}
                          disabled={index === 0}
                          aria-label={`Move ${card.title} up`}
                          className="inline-flex items-center gap-1 rounded border border-[#252C36] bg-[#171D29] px-2 py-1 text-[11px] text-[#E9E3D8] disabled:opacity-35"
                        >
                          <ArrowUp size={12} aria-hidden="true" /> Move Up
                        </button>
                        <button
                          type="button"
                          onClick={() => moveCard(index, 1)}
                          disabled={index === cards.length - 1}
                          aria-label={`Move ${card.title} down`}
                          className="inline-flex items-center gap-1 rounded border border-[#252C36] bg-[#171D29] px-2 py-1 text-[11px] text-[#E9E3D8] disabled:opacity-35"
                        >
                          <ArrowDown size={12} aria-hidden="true" /> Move Down
                        </button>
                      </div>
                    </div>

                    <h4 className="mt-2 text-sm font-semibold text-[#E9E3D8]">{card.title}</h4>
                    <p className="mt-1 text-xs leading-relaxed text-[#969BA8]">
                      {card.description}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#252C36]/70 pt-2">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#969BA8]">
                        <span className="inline-flex items-center gap-1 text-[#527D87]">
                          <MapPin size={12} aria-hidden="true" /> {getLocName(card.locationId)}
                        </span>
                        {card.participantIds.map((pid) => (
                          <span
                            key={pid}
                            className="inline-flex items-center gap-1 rounded bg-[#171D29] px-1.5 py-0.5 text-[#E9E3D8]"
                          >
                            <UserRound size={11} aria-hidden="true" /> {getCharName(pid)}
                          </span>
                        ))}
                      </div>

                      {/* Tag Selector */}
                      <label className="flex items-center gap-1.5 text-[11px] text-[#969BA8]">
                        <span>Tag:</span>
                        <select
                          value={card.statusTag}
                          onChange={(e) =>
                            updateCardTag(card.id, e.target.value as TimelineStatusTag)
                          }
                          aria-label={`Status tag for ${card.title}`}
                          className="rounded border border-[#252C36] bg-[#171D29] px-2 py-0.5 text-[11px] text-[#E9E3D8]"
                        >
                          {TIMELINE_STATUS_TAGS.map((tag) => (
                            <option key={tag} value={tag}>
                              {tag}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </li>

                  {gapAfter && (
                    <li
                      key={gapAfter.id}
                      className="flex items-center justify-between rounded border border-dashed px-3 py-1.5 text-xs"
                      style={{
                        borderColor: gapAfter.overlapsCriticalWindow ? '#8F303B' : '#252C36',
                        backgroundColor: gapAfter.overlapsCriticalWindow
                          ? 'rgba(143, 48, 59, 0.12)'
                          : 'rgba(23, 29, 41, 0.5)',
                        color: gapAfter.overlapsCriticalWindow ? '#F2A3AC' : '#969BA8',
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={12} aria-hidden="true" />
                        Missing Time Gap: {gapAfter.fromTime} → {gapAfter.toTime} (
                        {gapAfter.gapMinutes} min)
                      </span>
                      {gapAfter.overlapsCriticalWindow && (
                        <span className="font-mono-code text-[10px] uppercase tracking-wider text-[#D7BE91]">
                          Overlaps Incident Window
                        </span>
                      )}
                    </li>
                  )}
                </React.Fragment>
              );
            })}
          </ol>
        </div>

        {/* Side-by-Side Suspect Testimony & Location Matrix */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-md border border-[#252C36] bg-[#101218] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-1.5 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
                <Columns2 size={14} aria-hidden="true" /> Compare Suspect Alibis
              </h3>
              <span className="text-[11px] text-[#969BA8]">Select suspects</span>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {activeCase.characters.map((char) => {
                const selected = compareIds.includes(char.id);
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => toggleCompareSuspect(char.id)}
                    aria-pressed={selected}
                    className={`rounded border px-2.5 py-1 text-xs transition-colors ${
                      selected
                        ? 'border-[#B89B65] bg-[#B89B65]/20 text-[#D7BE91]'
                        : 'border-[#252C36] bg-[#171D29] text-[#969BA8]'
                    }`}
                  >
                    {char.name}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {activeCase.testimonies
                .filter((t) => compareIds.includes(t.characterId))
                .map((testimony) => {
                  const refutedByDiscovered = testimony.contradictedByEvidenceIds.filter((evId) =>
                    discoveredEvidenceIds.includes(evId),
                  );
                  const alreadyOnTimeline = cards.some((c) => c.id === `tl-claim-${testimony.id}`);
                  return (
                    <article
                      key={testimony.id}
                      className="rounded border border-[#252C36] bg-[#171D29]/85 p-3"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-[#E9E3D8]">
                          {getCharName(testimony.characterId)}
                        </span>
                        <span className="font-mono-code text-[11px] text-[#D7BE91]">
                          {testimony.claimedTimeWindow.start}–{testimony.claimedTimeWindow.end}
                        </span>
                      </div>
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#527D87]">
                        <MapPin size={11} aria-hidden="true" />{' '}
                        {getLocName(testimony.claimedLocationId)}
                      </p>
                      <p className="mt-1.5 text-xs italic leading-relaxed text-[#E9E3D8]/90">
                        “{testimony.statement}”
                      </p>
                      {refutedByDiscovered.length > 0 && (
                        <p className="mt-2 inline-flex items-center gap-1 rounded bg-[#8F303B]/25 px-2 py-0.5 text-[10px] text-[#F2A3AC]">
                          <ShieldAlert size={11} aria-hidden="true" /> Conflicts with{' '}
                          {refutedByDiscovered.length} discovered clue
                          {refutedByDiscovered.length === 1 ? '' : 's'}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => addTestimonyClaimCard(testimony)}
                        disabled={alreadyOnTimeline}
                        className="mt-2.5 inline-flex w-full items-center justify-center gap-1 rounded border border-[#B89B65]/40 bg-[#0A0B0F] px-2 py-1 text-[11px] text-[#D7BE91] disabled:opacity-45"
                      >
                        <Plus size={11} aria-hidden="true" />
                        {alreadyOnTimeline ? 'Added to Timeline' : 'Plot Claim on Timeline'}
                      </button>
                    </article>
                  );
                })}
            </div>
          </div>

          {/* Overlapping / Contradictory Claim Detector */}
          <div className="rounded-md border border-[#252C36] bg-[#101218] p-3.5">
            <h3 className="font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
              Overlap & Alibi Cross-Check
            </h3>
            {overlapFindings.length > 0 ? (
              <ul className="mt-2.5 space-y-2">
                {overlapFindings.map((finding) => (
                  <li
                    key={finding.id}
                    className="rounded border border-[#8F303B]/60 bg-[#8F303B]/15 p-2.5 text-xs"
                  >
                    <div className="font-semibold text-[#F2A3AC]">
                      {finding.characterAName} vs {finding.characterBName} ({finding.overlapWindow})
                    </div>
                    <p className="mt-0.5 text-[#E9E3D8]/85">{finding.reason}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-[#969BA8]">
                No evidence-backed alibi collisions detected yet. Discover more clues or compare
                additional testimonies.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
