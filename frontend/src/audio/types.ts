import { Howl, Howler } from 'howler';

export type MusicState =
  | 'main_menu'
  | 'exploration'
  | 'evidence_discovery'
  | 'interrogation'
  | 'contradiction'
  | 'accusation'
  | 'resolution_success'
  | 'resolution_failure';

export type MusicStemId =
  | 'menu_minimal_piano'
  | 'exploration_drone'
  | 'interrogation_tension'
  | 'accusation_escalation'
  | 'resolution_success'
  | 'resolution_failure';

export type EnvironmentCueId = 'rain_window' | 'fluorescent_hum';

export type SfxCueId =
  | 'distant_thunder'
  | 'clock_tick'
  | 'paper_rustle'
  | 'door_creak'
  | 'footstep_wood'
  | 'evidence_discovery'
  | 'contradiction_sting'
  | 'ui_hover'
  | 'ui_select';

export type AudioChannel = 'master' | 'music' | 'sfx' | 'environment' | 'voices';

export interface AudioVolumes {
  master: number;
  music: number;
  sfx: number;
  environment: number;
  voices: number;
}

export interface AudioSettingsState extends AudioVolumes {
  muted: boolean;
  lowStimulation: boolean;
  paused: boolean;
  pauseDuckMultiplier: number;
  subtitlesEnabled: boolean;
  voiceSynthesisEnabled: boolean;
}

export type SubtitleCategory = 'sfx' | 'environment' | 'voice' | 'music';

export interface SubtitleEvent {
  id: string;
  text: string;
  category: SubtitleCategory;
  durationMs: number;
  speakerId?: string;
  speakerName?: string;
  timestamp: number;
}

export type SubtitleListener = (event: SubtitleEvent) => void;

export interface SpatialPosition {
  x: number;
  y: number;
  z: number;
}

export interface PlaySfxOptions {
  volume?: number;
  rate?: number;
  pan?: number;
  subtitleText?: string;
  suppressSubtitle?: boolean;
  refDistance?: number;
  maxDistance?: number;
  rolloffFactor?: number;
}

export interface VoiceProfile {
  characterId: string;
  characterName?: string;
  pitch?: number;
  rate?: number;
  lang?: string;
  preferredVoiceNames?: string[];
}

export type SpeechProgressState = 'start' | 'boundary' | 'end' | 'error' | 'cancelled';

export interface SpeechProgressEvent {
  utteranceId: string;
  characterId?: string;
  state: SpeechProgressState;
  charIndex?: number;
  charLength?: number;
  elapsedMs?: number;
  text: string;
}

export type SpeechProgressListener = (event: SpeechProgressEvent) => void;

export interface MusicStateChangeEvent {
  previous: MusicState;
  current: MusicState;
  crossfadeMs: number;
  armed: boolean;
}

export type MusicStateListener = (event: MusicStateChangeEvent) => void;

export interface AudioTrackConfig {
  src: string;
  loop: boolean;
  volume?: number;
  preload?: boolean;
}

/**
 * Backend-agnostic playback handle wrapping Howler.js or a test/mock implementation.
 */
export interface AudioTrackHandle {
  play(): number;
  stop(id?: number): void;
  pause(id?: number): void;
  volume(vol?: number, id?: number): number;
  fade(from: number, to: number, durationMs: number, id?: number): void;
  rate(rateValue: number, id?: number): void;
  stereo(pan: number, id?: number): void;
  pos(x: number, y: number, z: number, id?: number): void;
  isPlaying(id?: number): boolean;
  unload(): void;
}

export type TrackFactory = (config: AudioTrackConfig) => AudioTrackHandle;

export interface AudioCueMetadata {
  filename: string;
  subtitle: string;
  durationMs: number;
  lowStimScale: number;
  highTransient?: boolean;
}

export const DEFAULT_AUDIO_BASE_PATH = '/assets/audio';

export const DEFAULT_AUDIO_SETTINGS: AudioSettingsState = {
  master: 0.85,
  music: 0.72,
  sfx: 0.85,
  environment: 0.65,
  voices: 0.9,
  muted: false,
  lowStimulation: false,
  paused: false,
  pauseDuckMultiplier: 0.28,
  subtitlesEnabled: true,
  voiceSynthesisEnabled: true,
};

export const MUSIC_STEM_FILES: Record<MusicStemId, string> = {
  menu_minimal_piano: 'menu_minimal_piano.wav',
  exploration_drone: 'exploration_drone.wav',
  interrogation_tension: 'interrogation_tension.wav',
  accusation_escalation: 'accusation_escalation.wav',
  resolution_success: 'resolution_success.wav',
  resolution_failure: 'resolution_failure.wav',
};

export const ENVIRONMENT_CUE_METADATA: Record<EnvironmentCueId, AudioCueMetadata> = {
  rain_window: {
    filename: 'rain_window.wav',
    subtitle: '[Steady rain pattering against the windowpane]',
    durationMs: 8000,
    lowStimScale: 0.65,
  },
  fluorescent_hum: {
    filename: 'fluorescent_hum.wav',
    subtitle: '[Overhead lamp hums softly]',
    durationMs: 4000,
    lowStimScale: 0.35,
  },
};

export const SFX_CUE_METADATA: Record<SfxCueId, AudioCueMetadata> = {
  distant_thunder: {
    filename: 'distant_thunder.wav',
    subtitle: '[Distant thunder rumbles outside]',
    durationMs: 5500,
    lowStimScale: 0.42,
    highTransient: true,
  },
  clock_tick: {
    filename: 'clock_tick.wav',
    subtitle: '[Desk clock ticks]',
    durationMs: 280,
    lowStimScale: 0.6,
  },
  paper_rustle: {
    filename: 'paper_rustle.wav',
    subtitle: '[Dossier pages rustle]',
    durationMs: 550,
    lowStimScale: 0.78,
  },
  door_creak: {
    filename: 'door_creak.wav',
    subtitle: '[Wooden door creaks]',
    durationMs: 1350,
    lowStimScale: 0.55,
    highTransient: true,
  },
  footstep_wood: {
    filename: 'footstep_wood.wav',
    subtitle: '[Footsteps echo on hardwood]',
    durationMs: 320,
    lowStimScale: 0.7,
  },
  evidence_discovery: {
    filename: 'evidence_discovery.wav',
    subtitle: '[Chime — key evidence uncovered]',
    durationMs: 2200,
    lowStimScale: 0.72,
  },
  contradiction_sting: {
    filename: 'contradiction_sting.wav',
    subtitle: '[Sharp sting — contradiction exposed]',
    durationMs: 2000,
    lowStimScale: 0.45,
    highTransient: true,
  },
  ui_hover: {
    filename: 'ui_hover.wav',
    subtitle: '[Subtle interface focus tick]',
    durationMs: 120,
    lowStimScale: 0.7,
  },
  ui_select: {
    filename: 'ui_select.wav',
    subtitle: '[Selection confirmed]',
    durationMs: 220,
    lowStimScale: 0.75,
  },
};

export const DEFAULT_SPATIAL_POSITIONS: Record<
  'desk_clock' | 'rain_window' | 'overhead_lamp' | 'office_door',
  SpatialPosition
> = {
  desk_clock: { x: 1.15, y: 0.85, z: -0.45 },
  rain_window: { x: -3.4, y: 1.6, z: -2.2 },
  overhead_lamp: { x: 0.0, y: 2.35, z: 0.1 },
  office_door: { x: 3.1, y: 1.2, z: 1.8 },
};

export function clampUnit(value: number, fallback = 0): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export function clampRange(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function normalizeBasePath(basePath?: string): string {
  const raw = (basePath ?? DEFAULT_AUDIO_BASE_PATH).trim();
  if (!raw) return DEFAULT_AUDIO_BASE_PATH;
  return raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

export function computeEffectiveChannelGain(
  channel: Exclude<AudioChannel, 'master'>,
  settings: AudioSettingsState,
  cueLowStimScale = 1,
): number {
  if (settings.muted) {
    return 0;
  }
  const master = clampUnit(settings.master, DEFAULT_AUDIO_SETTINGS.master);
  const channelVol = clampUnit(settings[channel], DEFAULT_AUDIO_SETTINGS[channel]);
  let gain = master * channelVol;

  if (settings.paused && (channel === 'music' || channel === 'environment')) {
    gain *= clampRange(
      settings.pauseDuckMultiplier,
      0.05,
      1,
      DEFAULT_AUDIO_SETTINGS.pauseDuckMultiplier,
    );
  }

  if (settings.lowStimulation) {
    const channelScale =
      channel === 'music'
        ? 0.7
        : channel === 'environment'
          ? 0.65
          : channel === 'sfx'
            ? 0.72
            : 0.92;
    gain *= channelScale * clampRange(cueLowStimScale, 0.1, 1, 1);
  }

  return clampUnit(gain, 0);
}

export function getGlobalAudioContext(): AudioContext | null {
  try {
    const howlerCtx = (Howler as unknown as { ctx?: AudioContext | null } | undefined)?.ctx;
    if (howlerCtx) {
      return howlerCtx;
    }
  } catch {
    // Ignore restricted environments
  }
  if (typeof window === 'undefined') {
    return null;
  }
  const w = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

export function createNoopTrackHandle(): AudioTrackHandle {
  let vol = 1;
  let playing = false;
  return {
    play() {
      playing = true;
      return 1;
    },
    stop() {
      playing = false;
    },
    pause() {
      playing = false;
    },
    volume(next?: number) {
      if (typeof next === 'number') {
        vol = clampUnit(next, vol);
      }
      return vol;
    },
    fade(_from: number, to: number) {
      vol = clampUnit(to, vol);
    },
    rate() {
      // no-op
    },
    stereo() {
      // no-op
    },
    pos() {
      // no-op
    },
    isPlaying() {
      return playing;
    },
    unload() {
      playing = false;
    },
  };
}

export function createHowlerTrackHandle(config: AudioTrackConfig): AudioTrackHandle {
  if (typeof window === 'undefined') {
    return createNoopTrackHandle();
  }
  let howl: Howl;
  try {
    howl = new Howl({
      src: [config.src],
      loop: config.loop,
      volume: clampUnit(config.volume ?? 1, 1),
      preload: config.preload ?? true,
    });
  } catch {
    return createNoopTrackHandle();
  }

  return {
    play() {
      try {
        return howl.play();
      } catch {
        return 0;
      }
    },
    stop(id?: number) {
      try {
        howl.stop(id);
      } catch {
        // Ignore teardown races
      }
    },
    pause(id?: number) {
      try {
        howl.pause(id);
      } catch {
        // Ignore
      }
    },
    volume(vol?: number, id?: number) {
      try {
        if (typeof vol === 'number') {
          const clamped = clampUnit(vol, 1);
          if (typeof id === 'number') {
            howl.volume(clamped, id);
          } else {
            howl.volume(clamped);
          }
          return clamped;
        }
        const current = typeof id === 'number' ? howl.volume(id) : howl.volume();
        return typeof current === 'number' ? current : 1;
      } catch {
        return 0;
      }
    },
    fade(from: number, to: number, durationMs: number, id?: number) {
      try {
        howl.fade(clampUnit(from, 0), clampUnit(to, 0), Math.max(0, durationMs), id);
      } catch {
        // Ignore
      }
    },
    rate(rateValue: number, id?: number) {
      try {
        howl.rate(clampRange(rateValue, 0.5, 2.0, 1.0), id);
      } catch {
        // Ignore
      }
    },
    stereo(pan: number, id?: number) {
      try {
        howl.stereo(clampRange(pan, -1, 1, 0), id);
      } catch {
        // Ignore
      }
    },
    pos(x: number, y: number, z: number, id?: number) {
      try {
        howl.pos(x, y, z, id);
      } catch {
        // Fallback stereo pan if spatial plugin unavailable
        try {
          howl.stereo(clampRange(x / 6, -1, 1, 0), id);
        } catch {
          // Ignore
        }
      }
    },
    isPlaying(id?: number) {
      try {
        return howl.playing(id);
      } catch {
        return false;
      }
    },
    unload() {
      try {
        howl.unload();
      } catch {
        // Ignore
      }
    },
  };
}
