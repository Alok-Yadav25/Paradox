import { Howler } from 'howler';
import { AdaptiveMusicEngine } from './AdaptiveMusicEngine';
import { EnvironmentAudio } from './EnvironmentAudio';
import { SoundEffects } from './SoundEffects';
import { SpeechBackend, VoiceSynth } from './VoiceSynth';
import {
  AudioChannel,
  AudioSettingsState,
  AudioVolumes,
  DEFAULT_AUDIO_BASE_PATH,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_SPATIAL_POSITIONS,
  EnvironmentCueId,
  MusicState,
  MusicStateListener,
  PlaySfxOptions,
  SfxCueId,
  SpatialPosition,
  SpeechProgressListener,
  SubtitleEvent,
  SubtitleListener,
  TrackFactory,
  VoiceProfile,
  clampRange,
  clampUnit,
  getGlobalAudioContext,
} from './types';

export interface AudioEngineOptions {
  basePath?: string;
  initialSettings?: Partial<AudioSettingsState>;
  trackFactory?: TrackFactory;
  getAudioContext?: () => AudioContext | null;
  speechBackend?: SpeechBackend | null;
  utteranceFactory?: (text: string) => SpeechSynthesisUtterance;
  fetcher?: typeof fetch;
}

export interface ExternalAudioSettingsPatch {
  master?: number;
  music?: number;
  sfx?: number;
  environment?: number;
  voices?: number;
  volumes?: Partial<AudioVolumes>;
  masterVolume?: number;
  musicVolume?: number;
  sfxVolume?: number;
  environmentVolume?: number;
  voiceVolume?: number;
  muted?: boolean;
  lowStimulation?: boolean;
  lowStimulationAudio?: boolean;
  paused?: boolean;
  pauseDuckMultiplier?: number;
  subtitlesEnabled?: boolean;
  voiceSynthesisEnabled?: boolean;
}

const GESTURE_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'click'] as const;

/**
 * Central adaptive audio facade for PARADOX — The Art of Deception.
 * Coordinates music state transitions, environmental ambience, 3D spatial SFX,
 * optional browser SpeechSynthesis, channel mixing, low-stimulation mode,
 * pause ducking, autoplay compliance, and accessibility subtitle events.
 */
export class AudioEngine {
  public readonly music: AdaptiveMusicEngine;
  public readonly environment: EnvironmentAudio;
  public readonly sfx: SoundEffects;
  public readonly voice: VoiceSynth;

  private settings: AudioSettingsState;
  private armed = false;
  private audioContext: AudioContext | null = null;
  private readonly getAudioContextFn: () => AudioContext | null;

  private readonly subtitleListeners = new Set<SubtitleListener>();
  private readonly armListeners = new Set<(armed: boolean) => void>();
  private detachGestures: (() => void) | null = null;

  constructor(options: AudioEngineOptions = {}) {
    this.settings = {
      ...DEFAULT_AUDIO_SETTINGS,
      ...this.sanitizeSettings(options.initialSettings ?? {}),
    };
    this.getAudioContextFn = options.getAudioContext ?? getGlobalAudioContext;

    const getSettings = (): AudioSettingsState => this.getSettings();
    const isArmed = (): boolean => this.armed;
    const emitSubtitle = (event: SubtitleEvent): void => this.emitSubtitle(event);
    const resolveContext = (): AudioContext | null => {
      if (!this.armed) {
        return null;
      }
      if (!this.audioContext) {
        this.audioContext = this.getAudioContextFn();
      }
      return this.audioContext;
    };

    this.sfx = new SoundEffects({
      basePath: options.basePath ?? DEFAULT_AUDIO_BASE_PATH,
      trackFactory: options.trackFactory,
      getSettings,
      isArmed,
      emitSubtitle,
      getAudioContext: resolveContext,
      fetcher: options.fetcher,
    });

    this.environment = new EnvironmentAudio({
      basePath: options.basePath ?? DEFAULT_AUDIO_BASE_PATH,
      trackFactory: options.trackFactory,
      getSettings,
      isArmed,
      emitSubtitle,
    });

    this.music = new AdaptiveMusicEngine({
      basePath: options.basePath ?? DEFAULT_AUDIO_BASE_PATH,
      trackFactory: options.trackFactory,
      getSettings,
      isArmed,
      onStingerCue: (cueId) => {
        this.sfx.play(cueId);
      },
    });

    this.voice = new VoiceSynth({
      getSettings,
      isArmed,
      emitSubtitle,
      speechBackend: options.speechBackend,
      utteranceFactory: options.utteranceFactory,
    });
  }

  public isArmed(): boolean {
    return this.armed;
  }

  public onArmChange(listener: (armed: boolean) => void): () => void {
    this.armListeners.add(listener);
    return () => {
      this.armListeners.delete(listener);
    };
  }

  /**
   * Arms audio playback after an explicit player gesture (autoplay compliance).
   */
  public async arm(): Promise<boolean> {
    if (!this.armed) {
      this.armed = true;
      this.audioContext = this.getAudioContextFn();
      if (this.audioContext && this.audioContext.state === 'suspended') {
        try {
          await this.audioContext.resume();
        } catch {
          // Safe fallback if browser blocks resume outside direct gesture stack
        }
      }
      this.applyGlobalHowlerMute();
      this.music.onArmed();
      this.environment.onArmed();
      for (const listener of this.armListeners) {
        listener(true);
      }
    } else if (this.audioContext && this.audioContext.state === 'suspended') {
      try {
        await this.audioContext.resume();
      } catch {
        // Ignore resume failure
      }
    }
    return this.armed;
  }

  /**
   * Registers one-shot DOM gesture listeners that arm audio on first interaction.
   */
  public attachGestureListeners(target?: EventTarget): () => void {
    if (this.detachGestures) {
      this.detachGestures();
    }
    const resolvedTarget =
      target ?? (typeof window !== 'undefined' ? (window as EventTarget) : undefined);
    if (!resolvedTarget || typeof resolvedTarget.addEventListener !== 'function') {
      return () => {};
    }

    const onFirstGesture = (): void => {
      cleanup();
      void this.arm();
    };

    const cleanup = (): void => {
      for (const evt of GESTURE_EVENTS) {
        resolvedTarget.removeEventListener(evt, onFirstGesture);
      }
      this.detachGestures = null;
    };

    for (const evt of GESTURE_EVENTS) {
      resolvedTarget.addEventListener(evt, onFirstGesture, { once: true, passive: true });
    }

    this.detachGestures = cleanup;
    return cleanup;
  }

  public getSettings(): AudioSettingsState {
    return { ...this.settings };
  }

  public setChannelVolume(channel: AudioChannel, value: number): void {
    const fallback = DEFAULT_AUDIO_SETTINGS[channel];
    this.settings = {
      ...this.settings,
      [channel]: clampUnit(value, fallback),
    };
    this.refreshActiveChannels();
  }

  public setVolumes(volumes: Partial<AudioVolumes>): void {
    this.settings = {
      ...this.settings,
      ...this.sanitizeSettings(volumes),
    };
    this.refreshActiveChannels();
  }

  public setMuted(muted: boolean): void {
    this.settings = {
      ...this.settings,
      muted: Boolean(muted),
    };
    this.applyGlobalHowlerMute();
    if (this.settings.muted) {
      this.voice.stop();
    }
    this.refreshActiveChannels();
  }

  public setLowStimulation(enabled: boolean): void {
    this.settings = {
      ...this.settings,
      lowStimulation: Boolean(enabled),
    };
    this.refreshActiveChannels(this.settings.lowStimulation ? 600 : 300);
  }

  public setPaused(paused: boolean, duckMultiplier?: number): void {
    this.settings = {
      ...this.settings,
      paused: Boolean(paused),
      pauseDuckMultiplier:
        typeof duckMultiplier === 'number'
          ? clampRange(duckMultiplier, 0.05, 1, this.settings.pauseDuckMultiplier)
          : this.settings.pauseDuckMultiplier,
    };
    this.refreshActiveChannels(260);
  }

  public setSubtitlesEnabled(enabled: boolean): void {
    this.settings = {
      ...this.settings,
      subtitlesEnabled: Boolean(enabled),
    };
  }

  public setVoiceSynthesisEnabled(enabled: boolean): void {
    this.settings = {
      ...this.settings,
      voiceSynthesisEnabled: Boolean(enabled),
    };
    if (!this.settings.voiceSynthesisEnabled) {
      this.voice.stop();
    }
  }

  public syncFromSettings(patch: ExternalAudioSettingsPatch): void {
    const next: Partial<AudioSettingsState> = {};
    if (patch.volumes) {
      if (typeof patch.volumes.master === 'number') next.master = patch.volumes.master;
      if (typeof patch.volumes.music === 'number') next.music = patch.volumes.music;
      if (typeof patch.volumes.sfx === 'number') next.sfx = patch.volumes.sfx;
      if (typeof patch.volumes.environment === 'number')
        next.environment = patch.volumes.environment;
      if (typeof patch.volumes.voices === 'number') next.voices = patch.volumes.voices;
    }
    if (typeof patch.master === 'number') next.master = patch.master;
    if (typeof patch.masterVolume === 'number') next.master = patch.masterVolume;
    if (typeof patch.music === 'number') next.music = patch.music;
    if (typeof patch.musicVolume === 'number') next.music = patch.musicVolume;
    if (typeof patch.sfx === 'number') next.sfx = patch.sfx;
    if (typeof patch.sfxVolume === 'number') next.sfx = patch.sfxVolume;
    if (typeof patch.environment === 'number') next.environment = patch.environment;
    if (typeof patch.environmentVolume === 'number') next.environment = patch.environmentVolume;
    if (typeof patch.voices === 'number') next.voices = patch.voices;
    if (typeof patch.voiceVolume === 'number') next.voices = patch.voiceVolume;
    if (typeof patch.muted === 'boolean') next.muted = patch.muted;
    if (typeof patch.lowStimulation === 'boolean') next.lowStimulation = patch.lowStimulation;
    if (typeof patch.lowStimulationAudio === 'boolean') {
      next.lowStimulation = patch.lowStimulationAudio;
    }
    if (typeof patch.paused === 'boolean') next.paused = patch.paused;
    if (typeof patch.pauseDuckMultiplier === 'number') {
      next.pauseDuckMultiplier = patch.pauseDuckMultiplier;
    }
    if (typeof patch.subtitlesEnabled === 'boolean') {
      next.subtitlesEnabled = patch.subtitlesEnabled;
    }
    if (typeof patch.voiceSynthesisEnabled === 'boolean') {
      next.voiceSynthesisEnabled = patch.voiceSynthesisEnabled;
    }

    const prevMuted = this.settings.muted;
    this.settings = {
      ...this.settings,
      ...this.sanitizeSettings(next),
    };
    if (this.settings.muted !== prevMuted) {
      this.applyGlobalHowlerMute();
      if (this.settings.muted) {
        this.voice.stop();
      }
    }
    if (!this.settings.voiceSynthesisEnabled) {
      this.voice.stop();
    }
    this.refreshActiveChannels();
  }

  public setMusicState(
    state: MusicState,
    options?: { crossfadeMs?: number; immediate?: boolean; triggerStinger?: boolean },
  ): void {
    this.music.setState(state, options);
  }

  public getMusicState(): MusicState {
    return this.music.getState();
  }

  public onMusicStateChange(listener: MusicStateListener): () => void {
    return this.music.onStateChange(listener);
  }

  public triggerEvidenceDiscovery(): void {
    this.music.setState('evidence_discovery');
  }

  public triggerContradiction(): void {
    this.music.setState('contradiction');
  }

  public playSfx(cueId: SfxCueId, options?: PlaySfxOptions): string | null {
    return this.sfx.play(cueId, options);
  }

  public playSpatialSfx(
    cueId: SfxCueId,
    position: SpatialPosition,
    options?: PlaySfxOptions,
  ): string | null {
    return this.sfx.playSpatial(cueId, position, options);
  }

  public setListenerPosition(position: SpatialPosition, forward?: SpatialPosition): void {
    this.sfx.setListenerPosition(position, forward);
    try {
      Howler?.pos?.(position.x, position.y, position.z);
    } catch {
      // Ignore in partial test environments
    }
  }

  public startEnvironment(
    cueId: EnvironmentCueId,
    options?: {
      position?: SpatialPosition;
      fadeMs?: number;
      volume?: number;
      emitSubtitleCue?: boolean;
    },
  ): void {
    this.environment.start(cueId, options);
  }

  public stopEnvironment(cueId: EnvironmentCueId, fadeMs?: number): void {
    this.environment.stop(cueId, fadeMs);
  }

  public stopAllEnvironment(fadeMs?: number): void {
    this.environment.stopAll(fadeMs);
  }

  public setEnvironmentPosition(cueId: EnvironmentCueId, position: SpatialPosition): void {
    this.environment.setPosition(cueId, position);
  }

  public startOfficeAmbience(): void {
    this.environment.start('rain_window', {
      position: DEFAULT_SPATIAL_POSITIONS.rain_window,
      volume: 0.72,
    });
    this.environment.start('fluorescent_hum', {
      position: DEFAULT_SPATIAL_POSITIONS.overhead_lamp,
      volume: 0.35,
    });
  }

  public speak(text: string, profile?: VoiceProfile): string | null {
    return this.voice.speak(text, profile);
  }

  public stopSpeaking(): void {
    this.voice.stop();
  }

  public onSpeechProgress(listener: SpeechProgressListener): () => void {
    return this.voice.onProgress(listener);
  }

  public onSubtitle(listener: SubtitleListener): () => void {
    this.subtitleListeners.add(listener);
    return () => {
      this.subtitleListeners.delete(listener);
    };
  }

  public dispose(): void {
    if (this.detachGestures) {
      this.detachGestures();
      this.detachGestures = null;
    }
    this.music.dispose();
    this.environment.dispose();
    this.sfx.dispose();
    this.voice.dispose();
    this.subtitleListeners.clear();
    this.armListeners.clear();
    this.armed = false;
    this.audioContext = null;
  }

  private emitSubtitle(event: SubtitleEvent): void {
    if (!this.settings.subtitlesEnabled) {
      return;
    }
    for (const listener of this.subtitleListeners) {
      listener(event);
    }
  }

  private refreshActiveChannels(fadeMs = 220): void {
    this.music.refreshVolumes(fadeMs);
    this.environment.refreshVolumes(fadeMs);
    this.sfx.refreshVolumes();
  }

  private applyGlobalHowlerMute(): void {
    if (!this.armed) {
      return;
    }
    try {
      Howler?.mute?.(this.settings.muted);
    } catch {
      // Ignore in mocked/headless tests
    }
  }

  private sanitizeSettings(partial: Partial<AudioSettingsState>): Partial<AudioSettingsState> {
    const out: Partial<AudioSettingsState> = {};
    if (partial.master !== undefined) {
      out.master = clampUnit(partial.master, DEFAULT_AUDIO_SETTINGS.master);
    }
    if (partial.music !== undefined) {
      out.music = clampUnit(partial.music, DEFAULT_AUDIO_SETTINGS.music);
    }
    if (partial.sfx !== undefined) {
      out.sfx = clampUnit(partial.sfx, DEFAULT_AUDIO_SETTINGS.sfx);
    }
    if (partial.environment !== undefined) {
      out.environment = clampUnit(partial.environment, DEFAULT_AUDIO_SETTINGS.environment);
    }
    if (partial.voices !== undefined) {
      out.voices = clampUnit(partial.voices, DEFAULT_AUDIO_SETTINGS.voices);
    }
    if (partial.muted !== undefined) {
      out.muted = Boolean(partial.muted);
    }
    if (partial.lowStimulation !== undefined) {
      out.lowStimulation = Boolean(partial.lowStimulation);
    }
    if (partial.paused !== undefined) {
      out.paused = Boolean(partial.paused);
    }
    if (partial.pauseDuckMultiplier !== undefined) {
      out.pauseDuckMultiplier = clampRange(
        partial.pauseDuckMultiplier,
        0.05,
        1,
        DEFAULT_AUDIO_SETTINGS.pauseDuckMultiplier,
      );
    }
    if (partial.subtitlesEnabled !== undefined) {
      out.subtitlesEnabled = Boolean(partial.subtitlesEnabled);
    }
    if (partial.voiceSynthesisEnabled !== undefined) {
      out.voiceSynthesisEnabled = Boolean(partial.voiceSynthesisEnabled);
    }
    return out;
  }
}
