import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import sampleCaseJson from '@shared/fixtures/sample_case.json';
import type { AnimationCue, Evidence, GroundTruth, SuggestedExpression } from '../game/core/types';
import { useGameStore } from '../stores/useGameStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import {
  DUST_MOTES_FRAGMENT_SHADER,
  FLICKER_LIGHT_FRAGMENT_SHADER,
  RAIN_WINDOW_FRAGMENT_SHADER,
  WET_ASPHALT_FRAGMENT_SHADER,
  createDustMotesMaterial,
  createDustPositions,
  createFlickerLightMaterial,
  createRainWindowMaterial,
  createVolumetricFogMaterial,
  createWetAsphaltMaterial,
  evaluateLightFlicker,
} from '../shaders';
import { CharacterPortrait2D, computeCharacterPose, inferOutfitSilhouette } from '../characters';
import {
  CaseReconstructionCinema,
  SceneTransitionOverlay,
  detectWebGL2Support,
} from '../cinematic';
import {
  BureauHQScene,
  CityLocationScene,
  EvidenceInspector3D,
  ForensicLabScene,
  HeroDeskScene,
  InterrogationRoomScene,
  MansionStudyScene,
  SceneFallback2D,
  SceneViewport,
  buildHotspotsForScene,
  getQualityConfig,
  resolveCityPreset,
  resolveEvidenceMeshKind,
  resolveSceneIdForLocation,
} from '../scenes';

const sampleCase = sampleCaseJson as unknown as GroundTruth;

describe('PARADOX 3D Graphics, Shaders, Characters, Cinematics & Scenes', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetSettings();
    useGameStore.getState().resetGame();
  });

  describe('WebGL2 capability & adaptive quality presets', () => {
    it('detects lack of WebGL2 gracefully in jsdom without throwing', () => {
      expect(detectWebGL2Support()).toBe(false);
    });

    it('maps low/medium/high/cinematic quality presets and pause/high-contrast flags accurately', () => {
      const low = getQualityConfig('low');
      const medium = getQualityConfig('medium');
      const high = getQualityConfig('high');
      const cinematic = getQualityConfig('cinematic');

      expect(low.postprocessing).toBe(false);
      expect(low.bloom).toBe(false);
      expect(low.shadows).toBe(false);
      expect(low.dpr).toBe(1);

      expect(medium.postprocessing).toBe(false);
      expect(medium.bloom).toBe(false);
      expect(medium.antialias).toBe(true);

      expect(high.postprocessing).toBe(true);
      expect(high.bloom).toBe(true);
      expect(high.vignette).toBe(true);
      expect(high.filmGrain).toBe(true);

      expect(cinematic.postprocessing).toBe(true);
      expect(cinematic.particleCount).toBeGreaterThan(high.particleCount);

      const highContrastConfig = getQualityConfig('cinematic', { highContrast: true });
      expect(highContrastConfig.postprocessing).toBe(false);

      const pausedConfig = getQualityConfig('high', { paused: true });
      expect(pausedConfig.frameloop).toBe('demand');
    });
  });

  describe('Custom GLSL shaders & atmospheric generators', () => {
    it('provides valid GLSL shader sources and constructs/disposes ShaderMaterials cleanly', () => {
      expect(RAIN_WINDOW_FRAGMENT_SHADER).toContain('uTime');
      expect(DUST_MOTES_FRAGMENT_SHADER).toContain('gl_PointCoord');
      expect(WET_ASPHALT_FRAGMENT_SHADER).toContain('uRainDensity');
      expect(FLICKER_LIGHT_FRAGMENT_SHADER).toContain('uHighContrast');

      const materials = [
        createRainWindowMaterial({ reducedMotion: false }),
        createDustMotesMaterial(),
        createVolumetricFogMaterial(),
        createWetAsphaltMaterial(),
        createFlickerLightMaterial({ mode: 'cold_fluorescent' }),
      ];

      for (const mat of materials) {
        expect(mat.uniforms).toBeDefined();
        mat.dispose();
      }
    });

    it('generates deterministic dust mote buffers and epilepsy-safe flicker values', () => {
      const a = createDustPositions(32, [4, 2, 4], 42);
      const b = createDustPositions(32, [4, 2, 4], 42);
      expect(a.positions).toHaveLength(96);
      expect(a.scales).toHaveLength(32);
      expect(Array.from(a.positions)).toEqual(Array.from(b.positions));

      for (let t = 0; t < 10; t += 0.15) {
        const warm = evaluateLightFlicker(t, 'warm_lamp', false, false);
        const cold = evaluateLightFlicker(t, 'cold_fluorescent', false, false);
        expect(warm).toBeGreaterThanOrEqual(0.85);
        expect(warm).toBeLessThanOrEqual(1.0);
        expect(cold).toBeGreaterThanOrEqual(0.85);
        expect(cold).toBeLessThanOrEqual(1.0);
      }

      expect(evaluateLightFlicker(1.7, 'cold_fluorescent', true, false)).toBe(1.0);
      expect(evaluateLightFlicker(1.7, 'cold_fluorescent', false, true)).toBe(1.0);
    });
  });

  describe('Stylized 3D character silhouettes & animation driver', () => {
    it('infers outfit silhouettes from character profiles', () => {
      const [julian, elena, marcus] = sampleCase.characters;
      expect(inferOutfitSilhouette(julian)).toBe('clockmaker_vest');
      expect(inferOutfitSilhouette(elena)).toBe('gallery_blazer');
      expect(inferOutfitSilhouette(marcus)).toBe('tailored_suit');
      expect(
        inferOutfitSilhouette({
          id: 'det_1',
          occupation: 'Private Detective',
          background: 'Vesper PD veteran',
        }),
      ).toBe('trench_coat');
    });

    it('computes distinct poses for every AnimationCue & SuggestedExpression and freezes oscillation on reducedMotion', () => {
      const cues: AnimationCue[] = [
        'idle_breathe',
        'lean_forward',
        'lean_back',
        'head_shake',
        'nod',
        'glances_away',
        'hand_gesture',
        'tense_posture',
      ];
      for (const cue of cues) {
        const pose = computeCharacterPose({ animationCue: cue, timeSeconds: 1.25 });
        expect(Number.isFinite(pose.torsoPitch)).toBe(true);
        expect(Number.isFinite(pose.headYaw)).toBe(true);
      }

      const expressions: SuggestedExpression[] = [
        'neutral',
        'frown',
        'wide_eyed',
        'clenched',
        'averted_gaze',
        'relieved',
        'smirk',
        'trembling',
      ];
      for (const exp of expressions) {
        const pose = computeCharacterPose({ suggestedExpression: exp, timeSeconds: 0.9 });
        expect(Number.isFinite(pose.browTilt)).toBe(true);
      }

      const staticA = computeCharacterPose({
        animationCue: 'idle_breathe',
        timeSeconds: 0.4,
        reducedMotion: true,
      });
      const staticB = computeCharacterPose({
        animationCue: 'idle_breathe',
        timeSeconds: 3.7,
        reducedMotion: true,
      });
      expect(staticA).toEqual(staticB);
      expect(staticA.breathScale).toBe(1.0);
    });

    it('renders accessible CharacterPortrait2D SVG', () => {
      const julian = sampleCase.characters[0];
      render(<CharacterPortrait2D character={julian} expression="clenched" />);
      expect(screen.getByRole('img', { name: /Julian Knox portrait/i })).toBeInTheDocument();
    });
  });

  describe('SceneFallback2D, SceneViewport & 3D scene wrappers', () => {
    it('builds location hotspots and resolves scene IDs and city presets cleanly', () => {
      const studyLoc = sampleCase.locations[0];
      const workshopLoc = sampleCase.locations[1];
      expect(resolveSceneIdForLocation(studyLoc)).toBe('mansion_study');
      expect(resolveSceneIdForLocation(workshopLoc)).toBe('city_location');
      expect(resolveCityPreset(workshopLoc)).toBe('workshop');

      const hotspots = buildHotspotsForScene({
        sceneId: 'mansion_study',
        activeCase: sampleCase,
        location: studyLoc,
        discoveredEvidenceIds: [],
        unlockedLocationIds: ['loc_study', 'loc_workshop'],
      });

      expect(hotspots.some((h) => h.evidenceId === 'ev_shattered_pendulum')).toBe(true);
      expect(hotspots.some((h) => h.id === 'hs_study_wall_safe')).toBe(true);
      expect(
        hotspots.some(
          (h) =>
            h.category === 'navigation' && h.targetLocationId === 'loc_conservatory' && h.locked,
        ),
      ).toBe(true);
    });

    it('falls back seamlessly to SceneFallback2D in jsdom and preserves keyboard hotspot & navigation access', () => {
      const onSelectHotspot = vi.fn();
      const onInspectEvidence = vi.fn();
      const onNavigateLocation = vi.fn();
      const onCapturePhoto = vi.fn();
      const onTogglePhotoMode = vi.fn();

      render(
        <SceneViewport
          sceneId="mansion_study"
          activeCase={sampleCase}
          location={sampleCase.locations[0]}
          discoveredEvidenceIds={[]}
          qualityPreset="low"
          observationAssist
          onSelectHotspot={onSelectHotspot}
          onInspectEvidence={onInspectEvidence}
          onNavigateLocation={onNavigateLocation}
          onCapturePhoto={onCapturePhoto}
          onTogglePhotoMode={onTogglePhotoMode}
        />,
      );

      const viewport = screen.getByTestId('scene-viewport');
      expect(viewport).toHaveAttribute('data-render-mode', '2d');
      expect(viewport).toHaveAttribute('data-quality-preset', 'low');
      expect(viewport).toHaveAttribute('data-postprocessing', 'disabled');

      expect(screen.getByTestId('scene-fallback-2d')).toBeInTheDocument();
      expect(screen.getByText(/Observation Assist Active/i)).toBeInTheDocument();

      // Accessible keyboard hotspot list
      const hotspotRegion = screen.getByRole('region', { name: /Scene Interactive Hotspots/i });
      expect(hotspotRegion).toBeInTheDocument();

      const clockButtons = screen.getAllByRole('button', { name: /Shattered Clock Pendulum/i });
      expect(clockButtons.length).toBeGreaterThanOrEqual(1);
      fireEvent.click(clockButtons[0]);

      expect(onSelectHotspot).toHaveBeenCalledWith(
        expect.objectContaining({ evidenceId: 'ev_shattered_pendulum' }),
      );
      expect(onInspectEvidence).toHaveBeenCalledWith('ev_shattered_pendulum');

      const workshopNavButtons = screen.getAllByRole('button', {
        name: /Go to Horology Workshop/i,
      });
      fireEvent.click(workshopNavButtons[0]);
      expect(onNavigateLocation).toHaveBeenCalledWith('loc_workshop');

      fireEvent.click(screen.getByRole('button', { name: /Photo Mode/i }));
      expect(onTogglePhotoMode).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole('button', { name: /Capture Scene Snapshot/i }));
      expect(onCapturePhoto).toHaveBeenCalledWith(null);
    });

    it('renders SceneFallback2D directly with observation highlight attributes', () => {
      const onSelect = vi.fn();
      const hotspots = buildHotspotsForScene({ sceneId: 'hero_desk' });

      render(
        <SceneFallback2D
          sceneId="hero_desk"
          hotspots={hotspots}
          observationAssist
          onSelectHotspot={onSelect}
        />,
      );

      const dossierBtn = screen.getByRole('button', { name: /Sealed Case Dossier/i });
      expect(dossierBtn).toHaveAttribute('data-observation-highlighted', 'true');
      fireEvent.click(dossierBtn);
      expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'hs_hero_case_file' }));
    });

    it('renders all specialized scene wrappers cleanly in fallback mode', () => {
      render(
        <div>
          <HeroDeskScene force2D />
          <BureauHQScene force2D />
          <MansionStudyScene force2D activeCase={sampleCase} location={sampleCase.locations[0]} />
          <InterrogationRoomScene force2D suspect={sampleCase.characters[0]} />
          <ForensicLabScene force2D />
          <CityLocationScene
            force2D
            location={{
              id: 'loc_hotel',
              name: 'Room 407',
              description: 'Velvet suite',
              zone: 'Luxury Hotel',
              scenePreset: 'luxury_hotel',
              connectedLocationIds: [],
              unlockedByDefault: true,
            }}
          />
        </div>,
      );

      expect(screen.getAllByTestId('scene-viewport')).toHaveLength(6);
    });
  });

  describe('EvidenceInspector3D fallback, procedural matching & interactive details', () => {
    it('maps evidence items to distinct procedural 3D object kinds', () => {
      expect(resolveEvidenceMeshKind(sampleCase.evidence[0])).toBe('pocketwatch');
      expect(resolveEvidenceMeshKind(sampleCase.evidence[2])).toBe('ledger');
      expect(resolveEvidenceMeshKind(sampleCase.evidence[3])).toBe('vial');

      const audioEv: Evidence = {
        ...sampleCase.evidence[0],
        id: 'ev_cassette',
        name: 'Wiretap Cassette',
        category: 'audio',
      };
      const digitalEv: Evidence = {
        ...sampleCase.evidence[0],
        id: 'ev_card',
        name: 'Security Access Keycard',
        category: 'digital',
      };
      const photoEv: Evidence = {
        ...sampleCase.evidence[0],
        id: 'ev_photo',
        name: 'Framed Photograph',
        category: 'personal',
      };

      expect(resolveEvidenceMeshKind(audioEv)).toBe('cassette');
      expect(resolveEvidenceMeshKind(digitalEv)).toBe('keycard');
      expect(resolveEvidenceMeshKind(photoEv)).toBe('photograph');
    });

    it('supports rotate, zoom, detail inspection, and collect callbacks in jsdom fallback', () => {
      const targetEvidence = sampleCase.evidence[0];
      const onInspectDetail = vi.fn();
      const onCollect = vi.fn();

      render(
        <EvidenceInspector3D
          evidence={targetEvidence}
          inspectedDetailIds={[]}
          onInspectDetail={onInspectDetail}
          onCollect={onCollect}
        />,
      );

      expect(screen.getByTestId('evidence-inspector-2d')).toHaveAttribute(
        'data-evidence-kind',
        'pocketwatch',
      );
      expect(screen.getByText(/Angle 15° • Zoom 1.0×/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Rotate Right/i }));
      expect(screen.getByText(/Angle 45° • Zoom 1.0×/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Zoom In/i }));
      expect(screen.getByText(/Angle 45° • Zoom 1.2×/i)).toBeInTheDocument();

      const detailBtn = screen.getByRole('button', { name: /Sheared Gear Notch/i });
      fireEvent.click(detailBtn);
      expect(onInspectDetail).toHaveBeenCalledWith(targetEvidence.inspectableDetails[0]);

      const collectBtn = screen.getByRole('button', { name: /Collect & Log Evidence/i });
      fireEvent.click(collectBtn);
      expect(onCollect).toHaveBeenCalledWith(targetEvidence);
    });
  });

  describe('Cinematics & CaseReconstructionCinema', () => {
    it('renders reconstruction beats from canonicalTimeline and supports transport + skip', () => {
      const onComplete = vi.fn();
      render(
        <CaseReconstructionCinema caseDef={sampleCase} reducedMotion onComplete={onComplete} />,
      );

      expect(screen.getByTestId('reconstruction-2d-stage')).toBeInTheDocument();
      expect(screen.getByText(/Beat 1 \/ 6/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Next beat/i }));
      expect(screen.getByText(/Beat 2 \/ 6/i)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Skip to Verdict/i }));
      expect(screen.getByText(/Beat 6 \/ 6/i)).toBeInTheDocument();
      expect(screen.getByText(/Truth Unmasked: Julian Knox/i)).toBeInTheDocument();
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('renders SceneTransitionOverlay with skip action', () => {
      const onSkip = vi.fn();
      const onComplete = vi.fn();
      render(
        <SceneTransitionOverlay
          active
          label="Entering Horology Workshop"
          kind="doorway"
          onSkip={onSkip}
          onComplete={onComplete}
        />,
      );

      expect(screen.getByText(/Entering Horology Workshop/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Skip Transition/i }));
      expect(onSkip).toHaveBeenCalledTimes(1);
      expect(onComplete).toHaveBeenCalledTimes(1);
    });
  });
});
