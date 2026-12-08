import {
  AudioSettingsState,
  AudioTrackHandle,
  ENVIRONMENT_CUE_METADATA,
  EnvironmentCueId,
  SpatialPosition,
  SubtitleEvent,
  TrackFactory,
  clampRange,
  clampUnit,
  computeEffectiveChannelGain,
  createHowlerTrackHandle,
  normalizeBasePath,
} from './types';

export interface EnvironmentAudioDeps {
  basePath?: string;
  trackFactory?: TrackFactory;
  getSettings: () => AudioSettingsState;
  isArmed: () => boolean;
  emitSubtitle: (event: SubtitleEvent) => void;
}

interface ActiveEnvironmentEntry {
  cueId: EnvironmentCueId;
  track: AudioTrackHandle;
  playId?: number;
  baseWeight: number;
  currentGain: number;
  position?: SpatialPosition;
  stopTimer?: ReturnType<typeof setTimeout>;
  desiredActive: boolean;
}

/**
 * Manages looping spatial/ambient environmental audio layers
 * (`rain_window`, `fluorescent_hum`) with smooth fades and low-stimulation scaling.
 */
export class EnvironmentAudio {
  private readonly basePath: string;
  private readonly trackFactory: TrackFactory;
  private readonly getSettings: () => AudioSettingsState;
  private readonly isArmed: () => boolean;
  private readonly emitSubtitle: (event: SubtitleEvent) => void;

  private readonly entries = new Map<EnvironmentCueId, ActiveEnvironmentEntry>();
  private seqCounter = 0;

  constructor(deps: EnvironmentAudioDeps) {
    this.basePath = normalizeBasePath(deps.basePath);
    this.trackFactory = deps.trackFactory ?? createHowlerTrackHandle;
    this.getSettings = deps.getSettings;
    this.isArmed = deps.isArmed;
    this.emitSubtitle = deps.emitSubtitle;
  }

  public start(
    cueId: EnvironmentCueId,
    options: {
      position?: SpatialPosition;
      fadeMs?: number;
      volume?: number;
      emitSubtitleCue?: boolean;
    } = {},
  ): void {
    const meta = ENVIRONMENT_CUE_METADATA[cueId];
    if (!meta) {
      return;
    }

    const entry = this.getOrCreateEntry(cueId);
    if (entry.stopTimer) {
      clearTimeout(entry.stopTimer);
      entry.stopTimer = undefined;
    }

    entry.desiredActive = true;
    entry.baseWeight = clampUnit(options.volume ?? 1, 1);
    if (options.position) {
      entry.position = { ...options.position };
    }

    if (options.emitSubtitleCue !== false) {
      this.seqCounter += 1;
      this.emitSubtitle({
        id: `env-${cueId}-${this.seqCounter}`,
        text: meta.subtitle,
        category: 'environment',
        durationMs: meta.durationMs,
        timestamp: Date.now(),
      });
    }

    if (!this.isArmed()) {
      return;
    }

    const targetGain = this.computeTargetGain(cueId, entry.baseWeight);
    const fadeMs = Math.max(0, options.fadeMs ?? (this.getSettings().lowStimulation ? 1400 : 900));

    if (!entry.playId || !entry.track.isPlaying(entry.playId)) {
      const id = entry.track.play();
      entry.playId = id;
      entry.track.volume(0, id);
      entry.currentGain = 0;
    }

    if (entry.position && entry.playId !== undefined) {
      entry.track.pos(entry.position.x, entry.position.y, entry.position.z, entry.playId);
    }

    entry.track.fade(entry.currentGain, targetGain, fadeMs, entry.playId);
    entry.currentGain = targetGain;
  }

  public stop(cueId: EnvironmentCueId, fadeMs = 700): void {
    const entry = this.entries.get(cueId);
    if (!entry) {
      return;
    }
    entry.desiredActive = false;
    if (entry.stopTimer) {
      clearTimeout(entry.stopTimer);
      entry.stopTimer = undefined;
    }

    if (!this.isArmed() || entry.playId === undefined) {
      entry.currentGain = 0;
      return;
    }

    const dur = Math.max(0, fadeMs);
    const playId = entry.playId;
    entry.track.fade(entry.currentGain, 0, dur, playId);
    entry.currentGain = 0;

    if (dur === 0) {
      entry.track.stop(playId);
      entry.playId = undefined;
      return;
    }

    entry.stopTimer = setTimeout(() => {
      if (!entry.desiredActive && entry.playId === playId) {
        entry.track.stop(playId);
        entry.playId = undefined;
      }
      entry.stopTimer = undefined;
    }, dur + 30);
  }

  public stopAll(fadeMs = 700): void {
    for (const cueId of this.entries.keys()) {
      this.stop(cueId, fadeMs);
    }
  }

  public setPosition(cueId: EnvironmentCueId, position: SpatialPosition): void {
    const entry = this.entries.get(cueId);
    if (!entry) {
      return;
    }
    entry.position = { ...position };
    if (this.isArmed() && entry.playId !== undefined) {
      entry.track.pos(position.x, position.y, position.z, entry.playId);
      entry.track.stereo(clampRange(position.x / 6, -1, 1, 0), entry.playId);
    }
  }

  public onArmed(): void {
    for (const entry of this.entries.values()) {
      if (entry.desiredActive) {
        this.start(entry.cueId, {
          position: entry.position,
          volume: entry.baseWeight,
          fadeMs: 900,
          emitSubtitleCue: false,
        });
      }
    }
  }

  public refreshVolumes(fadeMs = 200): void {
    if (!this.isArmed()) {
      return;
    }
    const settings = this.getSettings();
    const effectiveFade = settings.muted ? 40 : Math.max(0, fadeMs);

    for (const entry of this.entries.values()) {
      if (!entry.desiredActive || entry.playId === undefined) {
        continue;
      }
      const nextGain = this.computeTargetGain(entry.cueId, entry.baseWeight);
      if (Math.abs(nextGain - entry.currentGain) > 0.001) {
        entry.track.fade(entry.currentGain, nextGain, effectiveFade, entry.playId);
        entry.currentGain = nextGain;
      }
    }
  }

  public getActiveCues(): EnvironmentCueId[] {
    const active: EnvironmentCueId[] = [];
    for (const entry of this.entries.values()) {
      if (entry.desiredActive) {
        active.push(entry.cueId);
      }
    }
    return active;
  }

  public dispose(): void {
    for (const entry of this.entries.values()) {
      if (entry.stopTimer) {
        clearTimeout(entry.stopTimer);
      }
      entry.track.stop();
      entry.track.unload();
    }
    this.entries.clear();
  }

  private getOrCreateEntry(cueId: EnvironmentCueId): ActiveEnvironmentEntry {
    const existing = this.entries.get(cueId);
    if (existing) {
      return existing;
    }
    const meta = ENVIRONMENT_CUE_METADATA[cueId];
    const track = this.trackFactory({
      src: `${this.basePath}/${meta.filename}`,
      loop: true,
      volume: 0,
      preload: true,
    });
    const entry: ActiveEnvironmentEntry = {
      cueId,
      track,
      baseWeight: 1,
      currentGain: 0,
      desiredActive: false,
    };
    this.entries.set(cueId, entry);
    return entry;
  }

  private computeTargetGain(cueId: EnvironmentCueId, baseWeight: number): number {
    const meta = ENVIRONMENT_CUE_METADATA[cueId];
    const settings = this.getSettings();
    const channelGain = computeEffectiveChannelGain('environment', settings, meta.lowStimScale);
    return clampUnit(channelGain * baseWeight, 0);
  }
}
