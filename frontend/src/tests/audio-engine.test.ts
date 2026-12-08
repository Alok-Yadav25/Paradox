import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AudioEngine,
  AudioTrackConfig,
  AudioTrackHandle,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_SPATIAL_POSITIONS,
  MusicState,
  SFX_CUE_METADATA,
  SfxCueId,
  SpeechBackend,
  SpeechProgressEvent,
  SubtitleEvent,
  computeEffectiveChannelGain,
  createNoopTrackHandle,
} from '../audio';

interface FadeCall {
  from: number;
  to: number;
  durationMs: number;
  id?: number;
}

interface PosCall {
  x: number;
  y: number;
  z: number;
  id?: number;
}

class MockTrackHandle implements AudioTrackHandle {
  public readonly config: AudioTrackConfig;
  public playCount = 0;
  public stopCount = 0;
  public pauseCount = 0;
  public unloaded = false;
  public currentVolume: number;
  public playing = false;
  public fades: FadeCall[] = [];
  public positions: PosCall[] = [];
  public stereos: number[] = [];
  public rates: number[] = [];

  constructor(config: AudioTrackConfig) {
    this.config = config;
    this.currentVolume = config.volume ?? 1;
  }

  public play(): number {
    this.playCount += 1;
    this.playing = true;
    return this.playCount;
  }

  public stop(_id?: number): void {
    this.stopCount += 1;
    this.playing = false;
  }

  public pause(_id?: number): void {
    this.pauseCount += 1;
    this.playing = false;
  }

  public volume(vol?: number, _id?: number): number {
    if (typeof vol === 'number') {
      this.currentVolume = vol;
    }
    return this.currentVolume;
  }

  public fade(from: number, to: number, durationMs: number, id?: number): void {
    this.fades.push({ from, to, durationMs, id });
    this.currentVolume = to;
  }

  public rate(rateValue: number, _id?: number): void {
    this.rates.push(rateValue);
  }

  public stereo(pan: number, _id?: number): void {
    this.stereos.push(pan);
  }

  public pos(x: number, y: number, z: number, id?: number): void {
    this.positions.push({ x, y, z, id });
  }

  public isPlaying(_id?: number): boolean {
    return this.playing;
  }

  public unload(): void {
    this.unloaded = true;
    this.playing = false;
  }
}

function createTrackRegistry() {
  const tracks = new Map<string, MockTrackHandle>();
  const factory = (config: AudioTrackConfig): AudioTrackHandle => {
    const handle = new MockTrackHandle(config);
    tracks.set(config.src, handle);
    return handle;
  };
  const getByFilename = (filename: string): MockTrackHandle | undefined =>
    tracks.get(`/assets/audio/${filename}`);
  return { tracks, factory, getByFilename };
}

describe('PARADOX Adaptive Audio Engine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('enforces autoplay compliance until first player gesture arms the engine', async () => {
    const registry = createTrackRegistry();
    const resumeMock = vi.fn().mockResolvedValue(undefined);
    const mockCtx = {
      state: 'suspended',
      currentTime: 0,
      resume: resumeMock,
    } as unknown as AudioContext;

    const getCtx = vi.fn(() => mockCtx);
    const target = new EventTarget();

    const engine = new AudioEngine({
      trackFactory: registry.factory,
      getAudioContext: getCtx,
      speechBackend: null,
    });

    const detach = engine.attachGestureListeners(target);
    expect(engine.isArmed()).toBe(false);

    // Queuing music, ambience, and SFX before user gesture must not create AudioContext or play tracks
    engine.setMusicState('exploration');
    engine.startOfficeAmbience();
    engine.playSfx('ui_hover');

    expect(getCtx).not.toHaveBeenCalled();
    expect(registry.getByFilename('exploration_drone.wav')?.playCount ?? 0).toBe(0);
    expect(registry.getByFilename('rain_window.wav')?.playCount ?? 0).toBe(0);
    expect(registry.getByFilename('ui_hover.wav')).toBeUndefined();

    // Simulate first pointerdown gesture
    target.dispatchEvent(new Event('pointerdown'));
    await vi.runAllTimersAsync();

    expect(engine.isArmed()).toBe(true);
    expect(getCtx).toHaveBeenCalledTimes(1);
    expect(resumeMock).toHaveBeenCalledTimes(1);
    expect(registry.getByFilename('exploration_drone.wav')?.playCount).toBe(1);
    expect(registry.getByFilename('rain_window.wav')?.playCount).toBe(1);
    expect(registry.getByFilename('fluorescent_hum.wav')?.playCount).toBe(1);

    detach();
    engine.dispose();
  });

  it('smoothly crossfades across all 8 adaptive music states and triggers dramatic stingers', async () => {
    const registry = createTrackRegistry();
    const subtitles: SubtitleEvent[] = [];
    const stateEvents: Array<{ previous: MusicState; current: MusicState }> = [];

    const engine = new AudioEngine({
      trackFactory: registry.factory,
      getAudioContext: () => null,
      speechBackend: null,
    });
    engine.onSubtitle((evt) => subtitles.push(evt));
    engine.onMusicStateChange((evt) =>
      stateEvents.push({ previous: evt.previous, current: evt.current }),
    );

    await engine.arm();

    const orderedStates: MusicState[] = [
      'main_menu',
      'exploration',
      'evidence_discovery',
      'interrogation',
      'contradiction',
      'accusation',
      'resolution_success',
      'resolution_failure',
    ];

    // Transition main_menu -> exploration
    engine.setMusicState('exploration', { crossfadeMs: 1200 });
    const pianoTrack = registry.getByFilename('menu_minimal_piano.wav');
    const droneTrack = registry.getByFilename('exploration_drone.wav');
    expect(pianoTrack?.playCount).toBe(1);
    expect(droneTrack?.playCount).toBe(1);
    expect(droneTrack?.fades.at(-1)?.durationMs).toBe(1200);
    expect(droneTrack?.fades.at(-1)?.from).toBe(0);
    expect(droneTrack?.fades.at(-1)?.to).toBeGreaterThan(0);

    // Step through remaining states
    for (const state of orderedStates.slice(2)) {
      engine.setMusicState(state, { crossfadeMs: 900 });
    }
    vi.advanceTimersByTime(1500);

    expect(engine.getMusicState()).toBe('resolution_failure');
    expect(stateEvents.map((e) => e.current)).toEqual(orderedStates.slice(1));

    // Verify stingers fired with subtitles during evidence_discovery and contradiction
    expect(registry.getByFilename('evidence_discovery.wav')?.playCount).toBe(1);
    expect(registry.getByFilename('contradiction_sting.wav')?.playCount).toBe(1);
    expect(subtitles.some((s) => s.text.includes('evidence'))).toBe(true);
    expect(subtitles.some((s) => s.text.includes('contradiction'))).toBe(true);

    // Old inactive stems should be faded out cleanly to 0 and stopped
    expect(registry.getByFilename('interrogation_tension.wav')?.currentVolume).toBe(0);
    expect(registry.getByFilename('interrogation_tension.wav')?.playing).toBe(false);
    expect(registry.getByFilename('resolution_failure.wav')?.playing).toBe(true);

    engine.dispose();
  });

  it('clamps channel volumes safely, handles mute, and supports pause ducking', async () => {
    const registry = createTrackRegistry();
    const engine = new AudioEngine({
      trackFactory: registry.factory,
      getAudioContext: () => null,
      speechBackend: null,
    });
    await engine.arm();

    engine.setChannelVolume('master', 2.5);
    engine.setChannelVolume('music', -0.4);
    engine.setChannelVolume('sfx', Number.NaN);
    engine.setChannelVolume('environment', Number.POSITIVE_INFINITY);
    engine.setChannelVolume('voices', 0.42);

    const settings = engine.getSettings();
    expect(settings.master).toBe(1);
    expect(settings.music).toBe(0);
    expect(settings.sfx).toBe(DEFAULT_AUDIO_SETTINGS.sfx);
    expect(settings.environment).toBe(DEFAULT_AUDIO_SETTINGS.environment);
    expect(settings.voices).toBeCloseTo(0.42);

    // Sync via external settings patch (e.g. Zustand store)
    engine.syncFromSettings({
      masterVolume: 0.8,
      musicVolume: 0.5,
      environmentVolume: 0.6,
      sfxVolume: 0.9,
      voiceVolume: 0.75,
    });

    engine.setMusicState('exploration', { immediate: true });
    engine.startEnvironment('rain_window', { fadeMs: 0 });
    const droneTrack = registry.getByFilename('exploration_drone.wav');
    const rainTrack = registry.getByFilename('rain_window.wav');
    const normalDroneVol = droneTrack?.currentVolume ?? 0;
    const normalRainVol = rainTrack?.currentVolume ?? 0;
    expect(normalDroneVol).toBeGreaterThan(0);
    expect(normalRainVol).toBeGreaterThan(0);

    // Pause ducks music & environment while leaving SFX gain un-ducked
    engine.setPaused(true, 0.25);
    expect(droneTrack?.currentVolume).toBeCloseTo(normalDroneVol * 0.25, 3);
    expect(rainTrack?.currentVolume).toBeCloseTo(normalRainVol * 0.25, 3);
    expect(computeEffectiveChannelGain('sfx', engine.getSettings())).toBeCloseTo(0.8 * 0.9, 3);

    // Unpause restores prior levels
    engine.setPaused(false);
    expect(droneTrack?.currentVolume).toBeCloseTo(normalDroneVol, 3);
    expect(rainTrack?.currentVolume).toBeCloseTo(normalRainVol, 3);

    // Mute zeroes audible output while keeping stored slider preferences
    engine.setMuted(true);
    expect(droneTrack?.currentVolume).toBe(0);
    expect(rainTrack?.currentVolume).toBe(0);
    expect(engine.getSettings().music).toBe(0.5);

    engine.setMuted(false);
    expect(droneTrack?.currentVolume).toBeCloseTo(normalDroneVol, 3);

    engine.dispose();
  });

  it('attenuates transients/drones and slows crossfades in low-stimulation mode', async () => {
    const registry = createTrackRegistry();
    const engine = new AudioEngine({
      trackFactory: registry.factory,
      getAudioContext: () => null,
      speechBackend: null,
      initialSettings: {
        master: 1,
        music: 1,
        sfx: 1,
        environment: 1,
      },
    });
    await engine.arm();

    // Baseline contradiction sting & hum levels
    engine.playSfx('contradiction_sting');
    const baselineStingVol = registry.getByFilename('contradiction_sting.wav')?.currentVolume ?? 0;
    engine.startEnvironment('fluorescent_hum', { fadeMs: 0 });
    const humTrack = registry.getByFilename('fluorescent_hum.wav');
    const baselineHumVol = humTrack?.currentVolume ?? 0;

    // Enable low-stimulation mode
    engine.setLowStimulation(true);
    engine.playSfx('contradiction_sting');
    const lowStimStingVol = registry.getByFilename('contradiction_sting.wav')?.currentVolume ?? 0;
    expect(lowStimStingVol).toBeLessThan(baselineStingVol * 0.5);
    expect(humTrack?.currentVolume ?? 1).toBeLessThan(baselineHumVol * 0.5);

    // Crossfades extend to at least 1800ms in low-stimulation mode
    engine.setMusicState('interrogation', { crossfadeMs: 600 });
    const tensionTrack = registry.getByFilename('interrogation_tension.wav');
    expect(tensionTrack?.fades.at(-1)?.durationMs).toBeGreaterThanOrEqual(1800);

    engine.dispose();
  });

  it('emits structured subtitle events for every SFX, environment, and voice cue', async () => {
    const registry = createTrackRegistry();
    const events: SubtitleEvent[] = [];
    const engine = new AudioEngine({
      trackFactory: registry.factory,
      getAudioContext: () => null,
      speechBackend: null,
    });
    const unsubscribe = engine.onSubtitle((evt) => events.push(evt));

    await engine.arm();

    const allSfx = Object.keys(SFX_CUE_METADATA) as SfxCueId[];
    for (const cue of allSfx) {
      engine.playSfx(cue);
    }
    engine.startEnvironment('rain_window');
    engine.speak('I was in the conservatory at midnight.', {
      characterId: 'suspect-evelyn',
      characterName: 'Evelyn Vance',
      pitch: 1.15,
    });

    expect(events).toHaveLength(allSfx.length + 2);
    for (const evt of events) {
      expect(typeof evt.id).toBe('string');
      expect(evt.id.length).toBeGreaterThan(0);
      expect(typeof evt.text).toBe('string');
      expect(evt.text.length).toBeGreaterThan(0);
      expect(['sfx', 'environment', 'voice', 'music']).toContain(evt.category);
      expect(evt.durationMs).toBeGreaterThan(0);
    }

    const voiceEvt = events.at(-1);
    expect(voiceEvt?.category).toBe('voice');
    expect(voiceEvt?.text).toContain('Evelyn Vance:');

    // Disabling subtitles stops emission; unsubscribing stops listener delivery
    engine.setSubtitlesEnabled(false);
    engine.playSfx('clock_tick');
    expect(events).toHaveLength(allSfx.length + 2);

    engine.setSubtitlesEnabled(true);
    unsubscribe();
    engine.playSfx('paper_rustle');
    expect(events).toHaveLength(allSfx.length + 2);

    engine.dispose();
  });

  it('routes spatial SFX through Web Audio PannerNode when decoded and falls back to Howler pos', async () => {
    const registry = createTrackRegistry();
    const pannerPositions: Array<[number, number, number]> = [];
    const sourceStartMock = vi.fn();

    const mockPanner = {
      panningModel: 'equalpower',
      distanceModel: 'inverse',
      refDistance: 1,
      maxDistance: 10000,
      rolloffFactor: 1,
      positionX: { setValueAtTime: (x: number) => pannerPositions.push([x, 0, 0]) },
      positionY: {
        setValueAtTime: (y: number) => {
          const last = pannerPositions.at(-1);
          if (last) last[1] = y;
        },
      },
      positionZ: {
        setValueAtTime: (z: number) => {
          const last = pannerPositions.at(-1);
          if (last) last[2] = z;
        },
      },
      connect: vi.fn(),
    };

    const mockGain = {
      gain: { value: 1, setValueAtTime: vi.fn() },
      connect: vi.fn(),
    };

    const mockBuffer = { duration: 0.28 } as AudioBuffer;
    const mockCtx = {
      state: 'running',
      currentTime: 0,
      destination: {},
      listener: {
        positionX: { setValueAtTime: vi.fn() },
        positionY: { setValueAtTime: vi.fn() },
        positionZ: { setValueAtTime: vi.fn() },
      },
      createBufferSource: vi.fn(() => ({
        buffer: null as AudioBuffer | null,
        playbackRate: { value: 1 },
        connect: vi.fn(),
        start: sourceStartMock,
      })),
      createPanner: vi.fn(() => mockPanner),
      createGain: vi.fn(() => mockGain),
      decodeAudioData: vi.fn().mockResolvedValue(mockBuffer),
    } as unknown as AudioContext;

    const mockFetcher = vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(16),
    } as Response);

    const engine = new AudioEngine({
      trackFactory: registry.factory,
      getAudioContext: () => mockCtx,
      fetcher: mockFetcher as unknown as typeof fetch,
      speechBackend: null,
    });

    await engine.arm();
    engine.setListenerPosition({ x: 0, y: 1.4, z: 0 });

    // First spatial call triggers Howler fallback and warms Web Audio buffer decode
    engine.playSpatialSfx('clock_tick', DEFAULT_SPATIAL_POSITIONS.desk_clock);
    const clockTrack = registry.getByFilename('clock_tick.wav');
    expect(clockTrack?.positions.at(-1)).toMatchObject(DEFAULT_SPATIAL_POSITIONS.desk_clock);

    // Flush async fetch + decodeAudioData
    await vi.runAllTimersAsync();

    // Second spatial call hits PannerNode directly
    engine.playSpatialSfx('clock_tick', { x: 2.5, y: 1.0, z: -1.5 });
    expect(sourceStartMock).toHaveBeenCalledTimes(1);
    expect(pannerPositions.at(-1)).toEqual([2.5, 1.0, -1.5]);

    engine.dispose();
  });

  it('wraps optional SpeechSynthesis with per-character pitch/rate and progress callbacks', async () => {
    const registry = createTrackRegistry();
    const spokenUtterances: Array<Record<string, unknown>> = [];
    const progressEvents: SpeechProgressEvent[] = [];

    const mockBackend: SpeechBackend = {
      speak: vi.fn((utterance: SpeechSynthesisUtterance) => {
        spokenUtterances.push(utterance as unknown as Record<string, unknown>);
        utterance.onstart?.({} as SpeechSynthesisEvent);
        utterance.onboundary?.({
          charIndex: 4,
          charLength: 5,
          elapsedTime: 120,
        } as SpeechSynthesisEvent);
        utterance.onend?.({ elapsedTime: 900 } as SpeechSynthesisEvent);
      }),
      cancel: vi.fn(),
      getVoices: () => [{ name: 'Daniel (Noir)' } as SpeechSynthesisVoice],
    };

    const utteranceFactory = (text: string) =>
      ({
        text,
        volume: 1,
        pitch: 1,
        rate: 1,
        lang: 'en-US',
        voice: null,
      }) as unknown as SpeechSynthesisUtterance;

    const engine = new AudioEngine({
      trackFactory: registry.factory,
      getAudioContext: () => null,
      speechBackend: mockBackend,
      utteranceFactory,
    });

    engine.onSpeechProgress((evt) => progressEvents.push(evt));
    await engine.arm();

    engine.speak('Check the ledger timestamp.', {
      characterId: 'detective',
      characterName: 'Inspector Hale',
      pitch: 0.78,
      rate: 0.92,
      preferredVoiceNames: ['Daniel'],
    });

    expect(mockBackend.speak).toHaveBeenCalledTimes(1);
    expect(spokenUtterances[0]?.pitch).toBeCloseTo(0.78);
    expect(spokenUtterances[0]?.rate).toBeCloseTo(0.92);
    expect((spokenUtterances[0]?.voice as SpeechSynthesisVoice | undefined)?.name).toBe(
      'Daniel (Noir)',
    );
    expect(progressEvents.map((e) => e.state)).toEqual(['start', 'boundary', 'end']);

    // Sync via nested SettingsRecord-shaped store payload (useSettingsStore shape)
    engine.syncFromSettings({
      volumes: {
        master: 0.75,
        music: 0.4,
        sfx: 0.85,
        environment: 0.55,
        voices: 0.65,
      },
      lowStimulationAudio: true,
      voiceSynthesisEnabled: false,
      subtitlesEnabled: true,
    });
    expect(engine.getSettings().master).toBeCloseTo(0.75);
    expect(engine.getSettings().music).toBeCloseTo(0.4);
    expect(engine.getSettings().lowStimulation).toBe(true);
    expect(engine.getSettings().voiceSynthesisEnabled).toBe(false);

    // Muted voice still emits subtitle but skips speechBackend.speak
    engine.setMuted(true);
    engine.speak('Quiet line while muted.', { characterId: 'detective' });
    expect(mockBackend.speak).toHaveBeenCalledTimes(1);

    // voiceSynthesisEnabled = false skips speechBackend.speak even when unmuted
    engine.setMuted(false);
    engine.setVoiceSynthesisEnabled(false);
    engine.speak('Text-only subtitle line.', { characterId: 'detective' });
    expect(mockBackend.speak).toHaveBeenCalledTimes(1);

    // Re-enable voice synthesis and test cancellation callback
    engine.setVoiceSynthesisEnabled(true);
    const nonFinishingBackend: SpeechBackend = {
      speak: vi.fn((utterance: SpeechSynthesisUtterance) => {
        utterance.onstart?.({} as SpeechSynthesisEvent);
      }),
      cancel: vi.fn(),
    };
    const cancelEvents: SpeechProgressEvent[] = [];
    const engineCancel = new AudioEngine({
      trackFactory: registry.factory,
      getAudioContext: () => null,
      speechBackend: nonFinishingBackend,
      utteranceFactory,
    });
    engineCancel.onSpeechProgress((evt) => cancelEvents.push(evt));
    await engineCancel.arm();
    engineCancel.speak('Interrupted testimony.', { characterId: 'suspect-2' });
    engineCancel.stopSpeaking();
    expect(cancelEvents.map((e) => e.state)).toEqual(['start', 'cancelled']);
    engineCancel.dispose();

    engine.dispose();
  });

  it('degrades cleanly without throwing when Web Audio and SpeechSynthesis are completely absent', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());

    const noop = createNoopTrackHandle();
    const noopId = noop.play();
    expect(noop.isPlaying(noopId)).toBe(true);
    noop.fade(0, 0.5, 200, noopId);
    expect(noop.volume(undefined, noopId)).toBeCloseTo(0.5);
    noop.stop(noopId);
    expect(noop.isPlaying(noopId)).toBe(false);
    noop.unload();

    const engine = new AudioEngine({
      getAudioContext: () => null,
      speechBackend: null,
      fetcher: undefined,
    });

    expect(engine.voice.isAvailable()).toBe(false);
    await expect(engine.arm()).resolves.toBe(true);

    expect(() => {
      engine.setMusicState('accusation');
      engine.startOfficeAmbience();
      engine.setEnvironmentPosition('rain_window', { x: -2, y: 1, z: -1 });
      engine.playSfx('paper_rustle');
      engine.playSpatialSfx('door_creak', DEFAULT_SPATIAL_POSITIONS.office_door);
      engine.speak('Fallback test line.', { characterId: 'witness-1' });
      engine.setPaused(true);
      engine.setLowStimulation(true);
      engine.setMuted(true);
      engine.stopSpeaking();
      engine.stopAllEnvironment();
      engine.dispose();
    }).not.toThrow();
  });
});
