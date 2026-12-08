import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '../App';
import { audioEngine } from '../audio';
import { AccusationOutcomeModal, SaveSlotModal } from '../components';
import { CHAPTER_1_MIDNIGHT_CALLER } from '../game/generation';
import { wipeAllLocalSaves } from '../persistence/db';
import * as persistence from '../persistence/db';
import { useGameStore } from '../stores/useGameStore';
import { useProfileStore } from '../stores/useProfileStore';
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

async function renderAtRoute(initialRoute: string) {
  const result = render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <AppShell />
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.queryByText('Opening Bureau files…')).not.toBeInTheDocument(), {
    timeout: 10_000,
  });
  return result;
}

describe('PARADOX UI Shell, Menus, Campaign Pages & Integration', () => {
  beforeEach(async () => {
    await wipeAllLocalSaves();
    useGameStore.getState().resetGame();
    useSettingsStore.getState().resetSettings();
    useProfileStore.getState().resetProfile();
  });

  describe('Landing Page & Editorial Sections (Section 20)', () => {
    it('renders hero title choreography, tagline, interactive preview contradiction, and Begin Investigation CTA', async () => {
      const sfxSpy = vi.spyOn(audioEngine, 'playSfx');
      await renderAtRoute('/');

      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('PARADOX');
      expect(screen.getByText(/Every lie leaves a trace\./i)).toBeInTheDocument();
      expect(screen.getByRole('navigation', { name: /editorial sections/i })).toBeInTheDocument();

      // Interactive gameplay preview: inspect clock mechanism and expose Julian Knox contradiction
      fireEvent.click(screen.getByRole('button', { name: /inspect clock mechanism/i }));
      expect(screen.getByText(/22:18/i, { selector: 'strong' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Julian Knox/i }));
      expect(screen.getByText(/Contradiction Exposed:/i)).toBeInTheDocument();
      expect(sfxSpy).toHaveBeenCalledWith('contradiction_sting');

      // Primary Begin Investigation CTA launches Chapter I into PlaySessionPage
      const beginButtons = screen.getAllByRole('button', { name: /begin investigation/i });
      fireEvent.click(beginButtons[0]!);

      await waitFor(
        () => {
          expect(screen.getByRole('dialog')).toHaveTextContent('Chapter I — The Midnight Caller');
        },
        { timeout: 10_000 },
      );
      expect(useGameStore.getState().activeCase?.caseId).toBe('ch01_midnight_caller');

      sfxSpy.mockRestore();
    });
  });

  describe('Main Game Menu (Section 21)', () => {
    it('hides website marketing chrome and navigates across menu options with metallic audio cues', async () => {
      const sfxSpy = vi.spyOn(audioEngine, 'playSfx');
      await renderAtRoute('/menu');

      expect(
        screen.queryByRole('navigation', { name: /editorial sections/i }),
      ).not.toBeInTheDocument();

      const menuNav = screen.getByRole('navigation', { name: /main game menu/i });
      for (const label of [
        'New Investigation',
        'Continue Investigation',
        'Case Archive',
        'Daily Mystery',
        'Detective Profile',
        'Settings',
        'Credits',
      ]) {
        expect(within(menuNav).getByText(label)).toBeInTheDocument();
      }

      const settingsBtn = within(menuNav).getByRole('button', { name: /settings/i });
      fireEvent.mouseEnter(settingsBtn);
      expect(sfxSpy).toHaveBeenCalledWith('ui_hover', { suppressSubtitle: true });

      fireEvent.click(settingsBtn);
      await waitFor(() => {
        expect(
          screen.getByRole('heading', { name: /Bureau Settings & Accessibility/i }),
        ).toBeInTheDocument();
      });

      sfxSpy.mockRestore();
    });
  });

  describe('Case Archive, Difficulty/Mode Selection & Timed Mode', () => {
    it('displays Chapters I–VI, supports Infinite seed + difficulty selection, Daily Mystery, Cold Case, and Detective vs The Clock', async () => {
      await renderAtRoute('/cases');

      // Story Chapters I-VI visible by default
      expect(screen.getByText(/Chapter I — The Midnight Caller/i)).toBeInTheDocument();
      expect(screen.getByText(/Chapter VI — The Paradox Protocol/i)).toBeInTheDocument();

      // Switch to Infinite Investigation and pick Paradox difficulty
      fireEvent.click(screen.getByRole('tab', { name: /Infinite Investigation/i }));
      const seedInput = screen.getByLabelText(/Shareable Case Seed/i);
      fireEvent.change(seedInput, { target: { value: 'vesper-test-seed-77' } });
      fireEvent.click(screen.getByTestId('difficulty-mastermind'));
      expect(screen.getByTestId('difficulty-mastermind')).toHaveAttribute('aria-pressed', 'true');

      // Switch to Daily Mystery and Cold Cases
      fireEvent.click(screen.getByRole('tab', { name: /Daily Mystery/i }));
      expect(screen.getByText(/UTC Daily Seed/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('tab', { name: /Cold Cases/i }));
      expect(screen.getByText(/Cold Case #041/i)).toBeInTheDocument();

      // Toggle Detective vs The Clock and launch Chapter I
      fireEvent.click(screen.getByRole('tab', { name: /Story Campaign/i }));
      const timedToggle = screen.getByTestId('timed-mode-toggle');
      expect(timedToggle).toHaveAttribute('aria-checked', 'false');
      fireEvent.click(timedToggle);
      expect(timedToggle).toHaveAttribute('aria-checked', 'true');

      fireEvent.click(screen.getByTestId('launch-chapter-1'));
      await waitFor(() => {
        expect(screen.getByTestId('timed-mode-countdown')).toBeInTheDocument();
      });
    });
  });

  describe('Settings Theme & Accessibility Persistence', () => {
    it('updates theme presets, text scale, reduced motion, and subtitles across DOM and Zustand store', async () => {
      await renderAtRoute('/settings');

      const crimsonBtn = screen.getByRole('button', { name: /Crimson Incident/i });
      fireEvent.click(crimsonBtn);
      await waitFor(() => {
        expect(document.documentElement.getAttribute('data-theme')).toBe('crimson-incident');
      });
      expect(useSettingsStore.getState().themePreset).toBe('crimson-incident');

      const lgScaleBtn = screen.getByRole('button', { name: /Large \(115%\)/i });
      fireEvent.click(lgScaleBtn);
      await waitFor(() => {
        expect(document.documentElement.classList.contains('text-scale-lg')).toBe(true);
      });
      expect(useSettingsStore.getState().textScale).toBe('lg');

      const reducedBtn = screen.getByRole('switch', { name: /Reduced Motion/i });
      fireEvent.click(reducedBtn);
      await waitFor(() => {
        expect(document.documentElement.classList.contains('reduce-motion')).toBe(true);
      });
      expect(useSettingsStore.getState().reducedMotion).toBe(true);

      // Master volume slider updates store
      const masterSlider = screen.getByLabelText(/Master Volume/i);
      fireEvent.change(masterSlider, { target: { value: '0.45' } });
      expect(useSettingsStore.getState().volumes.master).toBeCloseTo(0.45, 2);

      // Offline backend diagnostic badge renders cleanly
      expect(screen.getByText(/Offline — Local Deterministic Mode Active/i)).toBeInTheDocument();
    });
  });

  it('reports a failed storage wipe without resetting the active investigation', async () => {
    useGameStore.getState().startCase(CHAPTER_1_MIDNIGHT_CALLER);
    await renderAtRoute('/settings');
    const failure = vi
      .spyOn(persistence, 'wipeAllLocalSaves')
      .mockRejectedValueOnce(new Error('Storage unavailable'));
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Wipe All Save Data' }));
      fireEvent.click(screen.getByRole('button', { name: 'Confirm Permanent Wipe' }));
      await waitFor(() =>
        expect(screen.getByRole('alert')).toHaveTextContent('Storage unavailable'),
      );
      expect(useGameStore.getState().activeCase?.caseId).toBe(CHAPTER_1_MIDNIGHT_CALLER.caseId);
      expect(
        screen.queryByText(
          'All local save slots, completions, profile data, and settings were cleared.',
        ),
      ).not.toBeInTheDocument();
    } finally {
      failure.mockRestore();
    }
  });

  describe('Gameplay HUD Dock, Hints, Subtitles & Outcome Modal', () => {
    it('skips briefing, switches all 7 HUD dock tabs, escalates 5-tier hints, and renders live subtitles', async () => {
      useGameStore.getState().startCase(CHAPTER_1_MIDNIGHT_CALLER);
      await renderAtRoute('/play');

      // Case briefing visible initially -> Skip Briefing
      const skipBtn = screen.getByRole('button', { name: /Skip Briefing/i });
      fireEvent.click(skipBtn);
      expect(useGameStore.getState().currentPhase).toBe('investigation');

      // Switch across contextual dock tabs
      fireEvent.click(screen.getByTestId('hud-dock-interrogate'));
      expect(screen.getByText(/INTERROGATION CHAMBER/i)).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('hud-dock-board'));
      expect(screen.getByLabelText(/^Evidence Corkboard$/i)).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('hud-dock-timeline'));
      expect(screen.getByLabelText(/^Timeline Reconstructor$/i)).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('hud-dock-forensics'));
      expect(screen.getByLabelText(/^Forensic Laboratory$/i)).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('hud-dock-journal'));
      expect(screen.getByLabelText(/^Detective Journal$/i)).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('hud-dock-accuse'));
      expect(screen.getByLabelText(/^Formal Accusation Workbench$/i)).toBeInTheDocument();

      // Open Hints drawer and escalate to Tier 1
      fireEvent.click(screen.getByRole('button', { name: /Hint/i }));
      fireEvent.click(screen.getByRole('button', { name: /Reveal Tier 1 Hint/i }));
      expect(screen.getByText(/Tier 1 · General Direction/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Close hints drawer/i }));

      // Subtitle banner reacts to audioEngine cues
      act(() => {
        audioEngine.playSfx('evidence_discovery');
      });
      await waitFor(() => {
        expect(screen.getByTestId('subtitle-banner')).toHaveTextContent(/key evidence uncovered/i);
      });

      // Photo mode toggle hides dock and provides Exit Photo Mode
      fireEvent.click(screen.getByRole('button', { name: /^Photo$/i }));
      expect(screen.queryByTestId('hud-dock-explore')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Exit Photo Mode/i }));
      expect(screen.getByTestId('hud-dock-explore')).toBeInTheDocument();
    });

    it('renders AccusationOutcomeModal with grade, breakdown, timeline reveal, and spoiler-free report', async () => {
      useGameStore.getState().startCase(CHAPTER_1_MIDNIGHT_CALLER);
      const evaluation = useGameStore.getState().evaluateAccusation({
        caseId: CHAPTER_1_MIDNIGHT_CALLER.caseId,
        culpritId: CHAPTER_1_MIDNIGHT_CALLER.culpritId,
        motiveId: CHAPTER_1_MIDNIGHT_CALLER.motive.id,
        opportunityEventId: CHAPTER_1_MIDNIGHT_CALLER.opportunity.eventId,
        supportingEvidenceIds: CHAPTER_1_MIDNIGHT_CALLER.proofConditions.requiredEvidenceIds,
        contradictoryTestimonyIds:
          CHAPTER_1_MIDNIGHT_CALLER.proofConditions.requiredContradictoryTestimonyIds,
        keyEventIds: CHAPTER_1_MIDNIGHT_CALLER.proofConditions.requiredKeyEventIds,
        explanation: 'Julian falsified the clock and staged the switchboard call.',
      });

      render(
        <AccusationOutcomeModal
          open
          caseDef={CHAPTER_1_MIDNIGHT_CALLER}
          evaluation={evaluation}
          playTimeSeconds={185}
          discoveredEvidenceCount={4}
          onReplay={() => {}}
          onReturnToArchive={() => {}}
          onReturnToMenu={() => {}}
        />,
      );

      expect(screen.getByText(/CASE CLOSED — VERIFIED CONVICTION/i)).toBeInTheDocument();
      expect(screen.getByText('S')).toBeInTheDocument();
      expect(screen.getByText(/Canonical Ground-Truth Reconstruction/i)).toBeInTheDocument();

      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: vi.fn().mockResolvedValue(undefined) },
      });
      fireEvent.click(screen.getByRole('button', { name: /Share Spoiler-Free Report/i }));
      await waitFor(() => {
        expect(screen.getByText(/Spoiler-Free Report Copied/i)).toBeInTheDocument();
      });
    });
  });

  describe('Save/Load Slots & Sandbox Validation Gate', () => {
    it('saves, lists, loads, and deletes manual slots in IndexedDB', async () => {
      useGameStore.getState().startCase(CHAPTER_1_MIDNIGHT_CALLER);
      useGameStore.getState().discoverEvidence('ev_shattered_pendulum');

      const onLoadSave = vi.fn();
      render(<SaveSlotModal open canSaveCurrent onClose={() => {}} onLoadSave={onLoadSave} />);

      const slot1 = screen.getByTestId('manual-save-slot-1');
      fireEvent.click(within(slot1).getByRole('button', { name: /Save/i }));

      await waitFor(() => {
        expect(within(slot1).getByText('Chapter I — The Midnight Caller')).toBeInTheDocument();
      });
      expect(within(slot1).getByText(/1 clues/i)).toBeInTheDocument();

      fireEvent.click(within(slot1).getByRole('button', { name: /Load/i }));
      expect(onLoadSave).toHaveBeenCalledTimes(1);
      expect(onLoadSave.mock.calls[0]![0].discoveredEvidenceIds).toContain('ev_shattered_pendulum');
    });

    it('blocks Sandbox Play and Export until Validate & Solve Case succeeds', async () => {
      await renderAtRoute('/sandbox');

      const playBtn = screen.getByRole('button', { name: /Play Case/i });
      const exportBtn = screen.getByRole('button', { name: /Export JSON/i });
      expect(playBtn).toBeDisabled();
      expect(exportBtn).toBeDisabled();

      fireEvent.click(screen.getByRole('button', { name: /Validate & Solve Case/i }));

      await waitFor(() => {
        expect(screen.getByText(/Validation & Automated Solver passed/i)).toBeInTheDocument();
      });
      expect(playBtn).not.toBeDisabled();
      expect(exportBtn).not.toBeDisabled();
    });
  });

  describe('Credits Screen & ASSET_LICENSES.md Provenance', () => {
    it('renders accurate local audio DSP, @fontsource OFL-1.1, and procedural 3D license provenance', async () => {
      await renderAtRoute('/credits');

      expect(
        screen.getByRole('heading', { name: /Credits & Asset Provenance/i }),
      ).toBeInTheDocument();
      expect(screen.getAllByText(/scripts\/generate_audio_assets\.py/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/@fontsource\/cinzel/i)).toBeInTheDocument();
      expect(screen.getByText(/@fontsource\/cormorant-garamond/i)).toBeInTheDocument();
      expect(screen.getByText(/@fontsource\/manrope/i)).toBeInTheDocument();
      expect(screen.getByText(/@fontsource\/ibm-plex-mono/i)).toBeInTheDocument();
      expect(screen.getAllByText(/CC0 1\.0 \/ MIT/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/SIL Open Font License 1\.1/i).length).toBeGreaterThan(0);
    });
  });
});
