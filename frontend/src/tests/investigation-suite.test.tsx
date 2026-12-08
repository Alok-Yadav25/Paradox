import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import sampleCaseRaw from '../../../shared/fixtures/sample_case.json';
import { audioEngine } from '../audio';
import { parseCaseDefinition } from '../game/core/schemas';
import {
  AccusationWorkbench,
  BOARD_RELATION_STYLES,
  decodeBoardEdgeLabel,
  DetectiveJournal,
  EvidenceBoard,
  EvidenceCollectionDrawer,
  ForensicLab,
  InterrogationPanel,
  TimelineReconstructor,
} from '../investigation';
import { useGameStore } from '../stores/useGameStore';
import { useSettingsStore } from '../stores/useSettingsStore';

class ResizeObserverMock {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;
  }
  if (typeof globalThis.DOMMatrixReadOnly === 'undefined') {
    globalThis.DOMMatrixReadOnly = class {
      m22 = 1;
      constructor() {}
    } as unknown as typeof DOMMatrixReadOnly;
  }
});

describe('PARADOX Investigation Tools & Gameplay UI Suite', () => {
  const sampleCase = parseCaseDefinition(sampleCaseRaw);

  beforeEach(() => {
    useGameStore.getState().resetGame();
    useSettingsStore.getState().resetSettings();
    useGameStore.getState().startCase(sampleCase);
  });

  describe('EvidenceBoard (Section 15)', () => {
    it('supports pinning cards, all 4 connection styles, undo/redo history, and board persistence without mutating ground truth', () => {
      const originalGroundTruth = JSON.stringify(useGameStore.getState().activeCase);
      useGameStore.getState().discoverEvidence('ev_shattered_pendulum');

      render(<EvidenceBoard />);

      const addJulianBtn = screen.getByRole('button', { name: /Add Julian Knox to board/i });
      const addPendulumBtn = screen.getByRole('button', {
        name: /Add Shattered Clock Pendulum to board/i,
      });

      fireEvent.click(addJulianBtn);
      fireEvent.click(addPendulumBtn);

      expect(useGameStore.getState().boardLayout.nodes).toHaveLength(2);

      // Select Contradiction relationship style (#8F303B + split-bolt icon + Contradiction badge)
      expect(BOARD_RELATION_STYLES.confirmed.color).toBe('#B89B65');
      expect(BOARD_RELATION_STYLES.contradiction.color).toBe('#8F303B');
      expect(BOARD_RELATION_STYLES.supporting.color).toBe('#527D87');
      expect(BOARD_RELATION_STYLES.hypothesis.color).toBe('#969BA8');

      const contradictionBtn = screen.getByRole('button', { name: /^Contradiction$/i });
      fireEvent.click(contradictionBtn);

      const boardNodes = useGameStore.getState().boardLayout.nodes;
      const sourceSelect = screen.getByLabelText('Source board card');
      const targetSelect = screen.getByLabelText('Target board card');
      const labelInput = screen.getByLabelText('Connection label');

      fireEvent.change(sourceSelect, { target: { value: boardNodes[1].id } });
      fireEvent.change(targetSelect, { target: { value: boardNodes[0].id } });
      fireEvent.change(labelInput, { target: { value: '22:18 stop refutes 22:45 chime' } });
      fireEvent.click(screen.getByRole('button', { name: /Connect \(Contradiction\)/i }));

      const edgesAfterConnect = useGameStore.getState().boardLayout.edges;
      expect(edgesAfterConnect).toHaveLength(1);
      const decoded = decodeBoardEdgeLabel(edgesAfterConnect[0].label);
      expect(decoded.relationType).toBe('contradiction');
      expect(decoded.text).toBe('22:18 stop refutes 22:45 chime');

      // Undo connection, then Redo connection
      const undoBtn = screen.getByRole('button', { name: /Undo board action/i });
      const redoBtn = screen.getByRole('button', { name: /Redo board action/i });
      expect(undoBtn).toBeEnabled();
      expect(redoBtn).toBeDisabled();

      fireEvent.click(undoBtn);
      expect(useGameStore.getState().boardLayout.edges).toHaveLength(0);
      expect(redoBtn).toBeEnabled();

      fireEvent.click(redoBtn);
      expect(useGameStore.getState().boardLayout.edges).toHaveLength(1);

      // Undo adding second node -> restores 1 node
      fireEvent.click(undoBtn);
      fireEvent.click(undoBtn);
      expect(useGameStore.getState().boardLayout.nodes).toHaveLength(1);

      // Clustering & filtering work cleanly
      fireEvent.click(screen.getByRole('button', { name: /^Cluster$/i }));
      fireEvent.click(screen.getByRole('button', { name: /^evidence$/i }));
      expect(
        screen.queryByRole('button', { name: /Add Julian Knox to board/i }),
      ).not.toBeInTheDocument();

      // Ground truth remains strictly immutable
      expect(JSON.stringify(useGameStore.getState().activeCase)).toBe(originalGroundTruth);
    });
  });

  describe('TimelineReconstructor (Section 16)', () => {
    it('hides hidden canonical events, supports keyboard reordering & status tagging, and validates sequence', () => {
      render(<TimelineReconstructor />);

      // Public events are visible; hidden canonical events are never leaked
      expect(screen.getByText('Marcus Departs Estate Grounds')).toBeInTheDocument();
      expect(screen.getByText('Body Discovered in Study')).toBeInTheDocument();
      expect(screen.queryByText('Fatal Confrontation in the Study')).not.toBeInTheDocument();
      expect(screen.queryByText('Clock Hands Moved to 22:45')).not.toBeInTheDocument();

      // Reorder second card up via keyboard-accessible Move Up button
      const moveBodyUp = screen.getByRole('button', {
        name: /Move Body Discovered in Study up/i,
      });
      fireEvent.click(moveBodyUp);

      // Sequence validation catches chronological inversion (23:05 before 22:05)
      fireEvent.click(screen.getByRole('button', { name: /Validate Sequence/i }));
      expect(screen.getByRole('status')).toHaveTextContent(/ordering conflict/i);

      // Sort back to chronological order & re-validate
      fireEvent.click(screen.getByRole('button', { name: /Sort by Time/i }));
      fireEvent.click(screen.getByRole('button', { name: /Validate Sequence/i }));
      expect(screen.getByRole('status')).toHaveTextContent(/consistent chronological order/i);

      // Tag an event status
      const tagSelect = screen.getByLabelText(/Status tag for Marcus Departs Estate Grounds/i);
      fireEvent.change(tagSelect, { target: { value: 'Disputed' } });
      expect((tagSelect as HTMLSelectElement).value).toBe('Disputed');

      // Plot suspect claim onto timeline
      const plotClaimButtons = screen.getAllByRole('button', { name: /Plot Claim on Timeline/i });
      fireEvent.click(plotClaimButtons[0]);
      expect(screen.getByText(/Claim \(22:00–23:00\)/i)).toBeInTheDocument();
    });
  });

  describe('ForensicLab (Section 14)', () => {
    it('keeps forensicFindings locked before solving and unlocks findings & deductions on UV puzzle completion', () => {
      useGameStore.getState().discoverEvidence('ev_embezzlement_ledger');

      render(<ForensicLab initialEvidenceId="ev_embezzlement_ledger" />);

      // Forensic findings must NOT be revealed prior to solving puzzle
      expect(
        screen.queryByText(/UV scan reveals Julian Knox's bench cipher/i),
      ).not.toBeInTheDocument();

      // Sweep UV beam over each of the 3 deterministic UV marker buttons
      const markerButtons = screen.getAllByRole('button', { name: /Inspect UV zone/i });
      expect(markerButtons).toHaveLength(3);
      for (const btn of markerButtons) {
        fireEvent.click(btn);
      }

      const completeBtn = screen.getByRole('button', { name: /Log UV Findings/i });
      expect(completeBtn).toBeEnabled();
      fireEvent.click(completeBtn);

      expect(useGameStore.getState().solvedForensicIds).toContain('ev_embezzlement_ledger');
      expect(useGameStore.getState().discoveredFactIds).toContain('fact_uv_ledger_forgeries');
      expect(screen.getByTestId('forensic-findings-panel')).toHaveTextContent(
        /UV scan reveals Julian Knox's bench cipher/i,
      );
    });

    it('solves timeline_align mechanical notch puzzle deterministically', () => {
      useGameStore.getState().discoverEvidence('ev_shattered_pendulum');
      render(<ForensicLab initialEvidenceId="ev_shattered_pendulum" />);

      const sliders = screen.getAllByRole('slider');
      expect(sliders).toHaveLength(3);

      // Read displayed target notch values from labels and align dials
      const notchMatches = Array.from(
        document.body.textContent?.matchAll(/Target (\d+)/g) ?? [],
      ).map((m) => Number(m[1]));
      expect(notchMatches).toHaveLength(3);

      sliders.forEach((slider, idx) => {
        fireEvent.change(slider, { target: { value: String(notchMatches[idx]) } });
      });

      const confirmBtn = screen.getByRole('button', {
        name: /Confirm Mechanical Alignment/i,
      });
      expect(confirmBtn).toBeEnabled();
      fireEvent.click(confirmBtn);

      expect(useGameStore.getState().solvedForensicIds).toContain('ev_shattered_pendulum');
      expect(screen.getByTestId('forensic-findings-panel')).toHaveTextContent(
        /clock stopped permanently at 22:18/i,
      );
    });
  });

  describe('DetectiveJournal (Section 25)', () => {
    it('supports full-text search and personal note CRUD without exposing hidden canonical events', () => {
      useGameStore.getState().discoverEvidence('ev_shattered_pendulum');

      render(<DetectiveJournal />);

      expect(screen.queryByText('Fatal Confrontation in the Study')).not.toBeInTheDocument();

      // Create note
      fireEvent.change(screen.getByLabelText('Journal note title'), {
        target: { value: 'Pendulum Fracture Note' },
      });
      fireEvent.change(screen.getByLabelText('Journal note body'), {
        target: { value: 'Clock stopped at 22:18, contradicting Julian.' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Save Note/i }));

      expect(useGameStore.getState().notes).toHaveLength(1);
      const noteId = useGameStore.getState().notes[0].id;
      const noteEl = screen.getByTestId(`journal-note-${noteId}`);
      expect(within(noteEl).getByText('Pendulum Fracture Note')).toBeInTheDocument();

      // Update note
      fireEvent.click(screen.getByRole('button', { name: /Edit note Pendulum Fracture Note/i }));
      fireEvent.change(screen.getByLabelText('Edit note title'), {
        target: { value: 'Updated Pendulum Theory' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Update/i }));
      expect(useGameStore.getState().notes[0].title).toBe('Updated Pendulum Theory');

      // Full-text search filters matching content
      const searchInput = screen.getByLabelText('Search detective journal');
      fireEvent.change(searchInput, { target: { value: 'Updated Pendulum' } });
      expect(screen.getByText('Updated Pendulum Theory')).toBeInTheDocument();
      fireEvent.change(searchInput, { target: { value: '' } });

      // Delete note
      fireEvent.click(screen.getByRole('button', { name: /Delete note Updated Pendulum Theory/i }));
      expect(useGameStore.getState().notes).toHaveLength(0);
    });
  });

  describe('InterrogationPanel (Section 9 & 10)', () => {
    it('displays narrative-state disclaimer, supports evidence presentation, contradiction challenge, and VoiceSynth playback', async () => {
      useGameStore.getState().discoverEvidence('ev_embezzlement_ledger');
      useGameStore.getState().discoverEvidence('ev_shattered_pendulum');
      const speakSpy = vi.spyOn(audioEngine, 'speak').mockReturnValue('voice-1');

      render(<InterrogationPanel initialSuspectId="char_julian_knox" />);

      expect(screen.getByText(/Simulated Narrative State/i)).toBeInTheDocument();
      expect(screen.getByTestId('ai-mode-indicator')).toHaveTextContent('Offline Engine');

      // Switch to Alibi topic tab
      fireEvent.click(screen.getByRole('tab', { name: 'Alibi' }));

      // Present UV ledger to Julian Knox -> discloses fact_uv_ledger_forgeries
      const evidenceSelect = screen.getByLabelText('Select evidence to present');
      fireEvent.change(evidenceSelect, { target: { value: 'ev_embezzlement_ledger' } });
      fireEvent.click(screen.getByRole('button', { name: /Present Evidence/i }));

      await waitFor(() => {
        expect(useGameStore.getState().dialogueHistory.length).toBeGreaterThanOrEqual(2);
      });
      expect(useGameStore.getState().discoveredFactIds).toContain('fact_uv_ledger_forgeries');

      // Trigger VoiceSynth playback button on character transcript line
      const voiceBtn = screen.getByRole('button', {
        name: /Play Julian Knox voice line/i,
      });
      fireEvent.click(voiceBtn);
      expect(speakSpy).toHaveBeenCalledTimes(1);

      // Open Compare Alibis drawer
      fireEvent.click(screen.getByRole('button', { name: /Compare Alibis/i }));
      expect(screen.getByLabelText('Compare Alibis Drawer')).toBeInTheDocument();

      // Challenge contradiction with Shattered Clock Pendulum
      fireEvent.change(evidenceSelect, { target: { value: 'ev_shattered_pendulum' } });
      fireEvent.click(screen.getByRole('button', { name: /Challenge Contradiction/i }));

      await waitFor(() => {
        expect(useGameStore.getState().dialogueHistory.length).toBeGreaterThanOrEqual(4);
      });

      speakSpy.mockRestore();
    });
  });

  describe('EvidenceCollectionDrawer & AccusationWorkbench (Section 17)', () => {
    it('gates misleading tags until player marks them and evaluates full accusation cleanly', () => {
      const onInspect3D = vi.fn();
      const onOpenForensicLab = vi.fn();
      const onSubmitted = vi.fn();

      useGameStore.getState().discoverEvidence('ev_shattered_pendulum');
      useGameStore.getState().discoverEvidence('ev_embezzlement_ledger');
      useGameStore.getState().discoverEvidence('ev_stained_cufflink');
      useGameStore.getState().discoverEvidence('ev_muddy_bootprint');

      render(
        <>
          <EvidenceCollectionDrawer
            onInspect3D={onInspect3D}
            onOpenForensicLab={onOpenForensicLab}
          />
          <AccusationWorkbench onSubmitted={onSubmitted} />
        </>,
      );

      // Misleading tag must NOT be leaked automatically for ev_muddy_bootprint
      const bootprintCard = screen.getByTestId('evidence-card-ev_muddy_bootprint');
      expect(within(bootprintCard).queryByText('Misleading')).not.toBeInTheDocument();

      // Player marks bootprint as Misleading -> badge appears
      fireEvent.click(within(bootprintCard).getByRole('button', { name: /Flag Misleading/i }));
      expect(within(bootprintCard).getByText('Misleading')).toBeInTheDocument();

      // Quick launch callbacks fire
      fireEvent.click(within(bootprintCard).getByRole('button', { name: /Inspect 3D/i }));
      expect(onInspect3D).toHaveBeenCalledWith('ev_muddy_bootprint');

      const ledgerCard = screen.getByTestId('evidence-card-ev_embezzlement_ledger');
      fireEvent.click(within(ledgerCard).getByRole('button', { name: /Forensic Lab/i }));
      expect(onOpenForensicLab).toHaveBeenCalledWith('ev_embezzlement_ledger');

      // Hidden opportunity event is formatted without spoiling culprit
      const opportunitySelect = screen.getByLabelText('Select opportunity event');
      expect(opportunitySelect.innerHTML).not.toContain('Julian confronts Arthur');

      // Build and submit complete accusation
      fireEvent.change(screen.getByLabelText('Select accused culprit'), {
        target: { value: 'char_julian_knox' },
      });
      fireEvent.change(screen.getByLabelText('Select motive'), {
        target: { value: 'mot_embezzlement_coverup' },
      });
      fireEvent.change(opportunitySelect, {
        target: { value: 'evt_study_assault' },
      });

      const workbench = screen.getByLabelText('Formal Accusation Workbench');
      fireEvent.click(within(workbench).getByLabelText(/Shattered Clock Pendulum/i));
      fireEvent.click(within(workbench).getByLabelText(/Annotated Workshop Ledger/i));
      fireEvent.click(within(workbench).getByLabelText(/Oil-Stained Gear Cufflink/i));
      fireEvent.click(within(workbench).getByLabelText(/Julian Knox.*22:00–23:00/i));
      fireEvent.click(within(workbench).getByLabelText(/22:18 — Critical Window/i));
      fireEvent.click(within(workbench).getByLabelText(/22:22 — Critical Window/i));

      fireEvent.change(screen.getByLabelText('Final case explanation'), {
        target: {
          value:
            'Julian Knox embezzled workshop gold, assaulted Arthur at 22:18, and falsified the clock face.',
        },
      });

      fireEvent.click(screen.getByRole('button', { name: /Submit Formal Accusation/i }));

      expect(onSubmitted).toHaveBeenCalledTimes(1);
      const evaluation = useGameStore.getState().lastEvaluation;
      expect(evaluation?.isCorrect).toBe(true);
      expect(evaluation?.verdict).toBe('solved');
      expect(evaluation?.grade).toBe('S');
      expect(evaluation?.score).toBe(100);
      expect(screen.getByTestId('accusation-evaluation-summary')).toHaveTextContent('Grade S');
    });
  });
});
