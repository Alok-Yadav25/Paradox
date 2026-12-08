import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { SaveGameSchema } from '../game/core/schemas';
import { CHAPTER_1_MIDNIGHT_CALLER as caseDef } from '../game/generation/campaignPacks';
import { resolveCaseFromSave } from '../hooks/resolveCaseFromSave';
import { AccusationWorkbench } from '../investigation/AccusationWorkbench';
import { TimelineReconstructor } from '../investigation/TimelineReconstructor';
import {
  attachSaveChecksum,
  createParadoxDb,
  loadSaveSlot,
  saveManualSlot,
  verifySaveIntegrity,
} from '../persistence/db';
import { useGameStore } from '../stores/useGameStore';

beforeEach(() => {
  useGameStore.getState().resetGame();
  useGameStore.getState().startCase(caseDef);
});

describe('Investigation progress regressions', () => {
  it('ignores invalid evidence and uncollected forensic completion events', () => {
    const game = useGameStore.getState();
    game.discoverEvidence('missing-exhibit');
    game.inspectEvidence('missing-exhibit', ['invented-fact']);
    game.completeForensicPuzzle('missing-exhibit');
    const forensic = caseDef.evidence.find((evidence) => evidence.forensicPuzzleType !== 'none')!;
    game.completeForensicPuzzle(forensic.id);
    expect(useGameStore.getState().discoveredEvidenceIds).toEqual([]);
    expect(useGameStore.getState().inspectedEvidenceIds).toEqual([]);
    expect(useGameStore.getState().discoveredFactIds).toEqual([]);
    expect(useGameStore.getState().solvedForensicIds).toEqual([]);
  });
  it('retains an accusation draft after leaving and reopening the workbench', () => {
    const first = render(<AccusationWorkbench />);
    fireEvent.change(screen.getByLabelText('Select accused culprit'), {
      target: { value: caseDef.culpritId },
    });
    fireEvent.change(screen.getByLabelText('Final case explanation'), {
      target: { value: 'The clock contradicts the recorded call.' },
    });
    first.unmount();
    render(<AccusationWorkbench />);
    expect(screen.getByLabelText('Select accused culprit')).toHaveValue(caseDef.culpritId);
    expect(screen.getByLabelText('Final case explanation')).toHaveValue(
      'The clock contradicts the recorded call.',
    );
  });

  it('retains reordered events and testimony cards after leaving the timeline', () => {
    const first = render(<TimelineReconstructor />);
    fireEvent.click(screen.getByRole('button', { name: /Move Body Discovered in Study up/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Plot Claim on Timeline/i })[0]!);
    const progress = structuredClone(useGameStore.getState().timelineProgress);
    expect(progress.customClaims).toHaveLength(1);
    first.unmount();
    render(<TimelineReconstructor />);
    expect(useGameStore.getState().timelineProgress).toEqual(progress);
    expect(screen.getByText(progress.customClaims[0]!.title)).toBeInTheDocument();
    const ordered = screen.getByRole('list', { name: 'Ordered timeline events' });
    expect(ordered.querySelector('[data-testid]')?.getAttribute('data-testid')).toBe(
      `timeline-card-${progress.orderIds[0]!.replace('tl-evt-', '')}`,
    );
  });

  it('exports a self-contained custom case with hints, clock, draft, timeline and verdict', async () => {
    const custom = { ...caseDef, caseId: 'custom-persistence-regression', mode: 'custom' as const };
    const store = useGameStore.getState();
    store.startCase(custom, 720);
    store.tickPlayTime(75);
    store.unlockNextHint(3);
    store.updateAccusationDraft({ culpritId: custom.culpritId, explanation: 'Preserve my work.' });
    store.updateTimelineProgress({
      caseId: custom.caseId,
      orderIds: ['tl-evt-evt_discovery'],
      customClaims: [],
      tagOverrides: {},
      compareIds: [custom.culpritId],
    });
    const result = store.evaluateAccusation({
      culpritId: custom.culpritId,
      motiveId: custom.motive.id,
      opportunityEventId: custom.opportunity.eventId,
      supportingEvidenceIds: custom.proofConditions.requiredEvidenceIds,
      contradictoryTestimonyIds: custom.proofConditions.requiredContradictoryTestimonyIds,
      keyEventIds: custom.proofConditions.requiredKeyEventIds,
      explanation: 'The evidence accounts for the staged call.',
    });
    const db = createParadoxDb(`ParadoxSession_${crypto.randomUUID()}`);
    try {
      const saved = await saveManualSlot(1, store.buildSaveSnapshot('manual', 1), db);
      expect(saved.schemaVersion).toBe('1.1.0');
      expect(saved.checksum).toMatch(/^px2-/);
      const loaded = await loadSaveSlot(saved.saveId, db);
      const definition = await resolveCaseFromSave(loaded.save!);
      store.resetGame();
      store.restoreFromSave(definition, loaded.save!);
      const restored = useGameStore.getState();
      expect(restored.activeCase).toEqual(custom);
      expect(restored.lastEvaluation).toEqual(result);
      expect(restored.currentPhase).toBe('resolved');
      expect(restored.timeLimitSeconds! - restored.playTimeSeconds).toBe(645);
      expect(restored.hintsUsed).toBe(1);
      expect(restored.accusationDraft?.explanation).toBe('Preserve my work.');
      expect(restored.timelineProgress.compareIds).toEqual([custom.culpritId]);
      restored.setPhase('investigation');
      expect(useGameStore.getState().currentPhase).toBe('resolved');
    } finally {
      await db.delete();
    }
  });

  it('detects corruption in previously unchecked board layouts and case definitions', () => {
    const saved = attachSaveChecksum(useGameStore.getState().buildSaveSnapshot('auto', 0));
    expect(verifySaveIntegrity(saved)).toBe(true);
    expect(
      verifySaveIntegrity({
        ...saved,
        boardLayout: { nodes: [], edges: [{ id: 'changed', source: 'a', target: 'b' }] },
      }),
    ).toBe(false);
    expect(
      verifySaveIntegrity({ ...saved, caseDefinition: { ...caseDef, title: 'Changed case' } }),
    ).toBe(false);
  });

  it('recovers legacy resolved checkpoints without leaving an empty, locked investigation', () => {
    const save = useGameStore.getState().buildSaveSnapshot('auto', 0);
    delete save.lastEvaluation;
    delete save.caseDefinition;
    save.schemaVersion = '1.0.0';
    save.currentPhase = 'resolved';
    useGameStore.getState().restoreFromSave(caseDef, save);
    expect(useGameStore.getState().currentPhase).toBe('accusation');
  });

  it('enforces hint budgets across restores and resets them for a new investigation', () => {
    const store = useGameStore.getState();
    for (let i = 0; i < 6; i++) store.unlockNextHint(3);
    expect(useGameStore.getState().hintsUsed).toBe(3);
    const save = store.buildSaveSnapshot('auto', 0);
    store.resetGame();
    store.restoreFromSave(caseDef, save);
    store.unlockNextHint(3);
    expect(useGameStore.getState().hintsUsed).toBe(3);
    store.startCase(caseDef);
    expect(useGameStore.getState().hintsUsed).toBe(0);
    expect(useGameStore.getState().timeLimitSeconds).toBeNull();
  });

  it('reveals only the inspected detail and rejects imported drafts with invalid field types', () => {
    const evidence = structuredClone(
      caseDef.evidence.find((ev) =>
        ev.inspectableDetails.some((d) => d.revealsFactIds.length > 0),
      )!,
    );
    evidence.inspectableDetails.push({
      ...evidence.inspectableDetails[0]!,
      id: 'other-detail',
      revealsFactIds: ['protected-other-detail'],
    });
    useGameStore.getState().startCase({
      ...caseDef,
      evidence: [evidence, ...caseDef.evidence.filter((ev) => ev.id !== evidence.id)],
    });
    const selected = evidence.inspectableDetails.find((d) => d.revealsFactIds.length > 0)!;
    useGameStore.getState().discoverEvidence(evidence.id);
    useGameStore
      .getState()
      .inspectEvidence(evidence.id, [...selected.revealsFactIds, 'invented-fact']);
    expect(useGameStore.getState().discoveredFactIds).toEqual(selected.revealsFactIds);
    const save = useGameStore.getState().buildSaveSnapshot('auto', 0);
    expect(
      SaveGameSchema.safeParse({ ...save, accusationDraft: { culpritId: '', explanation: 'A' } })
        .success,
    ).toBe(true);
    expect(
      SaveGameSchema.safeParse({ ...save, accusationDraft: { supportingEvidenceIds: 'invalid' } })
        .success,
    ).toBe(false);
  });
});
