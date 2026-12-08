import {
  AudioSettingsState,
  AudioTrackHandle,
  MUSIC_STEM_FILES,
  MusicState,
  MusicStateChangeEvent,
  MusicStateListener,
  MusicStemId,
  SfxCueId,
  TrackFactory,
  clampUnit,
  computeEffectiveChannelGain,
  createHowlerTrackHandle,
  normalizeBasePath,
} from './types';

export interface AdaptiveMusicEngineDeps {
  basePath?: string;
  trackFactory?: TrackFactory;
  getSettings: () => AudioSettingsState;
  isArmed: () => boolean;
  onStingerCue?: (cueId: Extract<SfxCueId, 'evidence_discovery' | 'contradiction_sting'>) => void;
}

interface StemLayerState {
  stemId: MusicStemId;
  track: AudioTrackHandle;
  playId?: number;
  targetWeight: number;
  currentGain: number;
  stopTimer?: ReturnType<typeof setTimeout>;
}

export const MUSIC_STATE_MIXES: Record<MusicState, Partial<Record<MusicStemId, number>>> = {
  main_menu: {
    menu_minimal_piano: 1.0,
  },
  exploration: {
    exploration_drone: 0.94,
    menu_minimal_piano: 0.16,
  },
  evidence_discovery: {
    exploration_drone: 0.62,
    menu_minimal_piano: 0.56,
  },
  interrogation: {
    interrogation_tension: 0.95,
    exploration_drone: 0.22,
  },
  contradiction: {
    accusation_escalation: 0.72,
    interrogation_tension: 0.48,
  },
  accusation: {
    accusation_escalation: 1.0,
    exploration_drone: 0.24,
  },
  resolution_success: {
    resolution_success: 1.0,
  },
  resolution_failure: {
    resolution_failure: 1.0,
  },
};

const ALL_STEMS: MusicStemId[] = Object.keys(MUSIC_STEM_FILES) as MusicStemId[];

/**
 * Adaptive soundtrack state machine managing smooth layered crossfades
 * across PARADOX's 8 narrative and investigative states.
 */
export class AdaptiveMusicEngine {
  private readonly basePath: string;
  private readonly trackFactory: TrackFactory;
  private readonly getSettings: () => AudioSettingsState;
  private readonly isArmed: () => boolean;
  private readonly onStingerCue?: (
    cueId: Extract<SfxCueId, 'evidence_discovery' | 'contradiction_sting'>,
  ) => void;

  private readonly stems = new Map<MusicStemId, StemLayerState>();
  private readonly stateListeners = new Set<MusicStateListener>();
  private currentState: MusicState = 'main_menu';

  constructor(deps: AdaptiveMusicEngineDeps) {
    this.basePath = normalizeBasePath(deps.basePath);
    this.trackFactory = deps.trackFactory ?? createHowlerTrackHandle;
    this.getSettings = deps.getSettings;
    this.isArmed = deps.isArmed;
    this.onStingerCue = deps.onStingerCue;
  }

  public getState(): MusicState {
    return this.currentState;
  }

  public onStateChange(listener: MusicStateListener): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public setState(
    nextState: MusicState,
    options: { crossfadeMs?: number; immediate?: boolean; triggerStinger?: boolean } = {},
  ): void {
    const previous = this.currentState;
    const isSameState = previous === nextState;
    this.currentState = nextState;

    const settings = this.getSettings();
    const defaultCrossfade =
      nextState === 'contradiction' || nextState === 'evidence_discovery' ? 750 : 1400;
    let crossfadeMs = options.immediate ? 0 : Math.max(0, options.crossfadeMs ?? defaultCrossfade);

    if (settings.lowStimulation && !options.immediate) {
      crossfadeMs = Math.max(crossfadeMs, 1800);
    }

    const mix = MUSIC_STATE_MIXES[nextState];
    const shouldPlayStinger =
      options.triggerStinger !== false &&
      !isSameState &&
      (nextState === 'evidence_discovery' || nextState === 'contradiction');

    if (shouldPlayStinger) {
      if (nextState === 'evidence_discovery') {
        this.onStingerCue?.('evidence_discovery');
      } else if (nextState === 'contradiction') {
        this.onStingerCue?.('contradiction_sting');
      }
    }

    this.applyMix(mix, crossfadeMs);

    if (!isSameState) {
      const evt: MusicStateChangeEvent = {
        previous,
        current: nextState,
        crossfadeMs,
        armed: this.isArmed(),
      };
      for (const listener of this.stateListeners) {
        listener(evt);
      }
    }
  }

  public onArmed(): void {
    const mix = MUSIC_STATE_MIXES[this.currentState];
    const fadeMs = this.getSettings().lowStimulation ? 1600 : 1100;
    this.applyMix(mix, fadeMs);
  }

  public refreshVolumes(fadeMs = 220): void {
    if (!this.isArmed()) {
      return;
    }
    const settings = this.getSettings();
    const effectiveFade = settings.muted ? 50 : Math.max(0, fadeMs);
    const channelGain = this.computeMusicChannelGain();

    for (const entry of this.stems.values()) {
      if (entry.targetWeight <= 0 || entry.playId === undefined) {
        continue;
      }
      const nextGain = clampUnit(entry.targetWeight * channelGain, 0);
      if (Math.abs(nextGain - entry.currentGain) > 0.001) {
        entry.track.fade(entry.currentGain, nextGain, effectiveFade, entry.playId);
        entry.currentGain = nextGain;
      }
    }
  }

  public getStemWeights(): Partial<Record<MusicStemId, number>> {
    const weights: Partial<Record<MusicStemId, number>> = {};
    for (const [stemId, entry] of this.stems.entries()) {
      if (entry.targetWeight > 0) {
        weights[stemId] = entry.targetWeight;
      }
    }
    return weights;
  }

  public getStemEffectiveGain(stemId: MusicStemId): number {
    return this.stems.get(stemId)?.currentGain ?? 0;
  }

  public stopAll(fadeMs = 600): void {
    this.applyMix({}, Math.max(0, fadeMs));
  }

  public dispose(): void {
    for (const entry of this.stems.values()) {
      if (entry.stopTimer) {
        clearTimeout(entry.stopTimer);
      }
      entry.track.stop();
      entry.track.unload();
    }
    this.stems.clear();
    this.stateListeners.clear();
  }

  private applyMix(mix: Partial<Record<MusicStemId, number>>, crossfadeMs: number): void {
    const armed = this.isArmed();
    const channelGain = this.computeMusicChannelGain();

    for (const stemId of ALL_STEMS) {
      const targetWeight = clampUnit(mix[stemId] ?? 0, 0);
      if (targetWeight <= 0 && !this.stems.has(stemId)) {
        continue;
      }

      const entry = this.getOrCreateStem(stemId);
      entry.targetWeight = targetWeight;

      if (targetWeight > 0) {
        if (entry.stopTimer) {
          clearTimeout(entry.stopTimer);
          entry.stopTimer = undefined;
        }
        if (!armed) {
          continue;
        }
        const nextGain = clampUnit(targetWeight * channelGain, 0);
        if (entry.playId === undefined || !entry.track.isPlaying(entry.playId)) {
          const playId = entry.track.play();
          entry.playId = playId;
          entry.track.volume(0, playId);
          entry.currentGain = 0;
        }
        if (crossfadeMs === 0) {
          entry.track.volume(nextGain, entry.playId);
        } else {
          entry.track.fade(entry.currentGain, nextGain, crossfadeMs, entry.playId);
        }
        entry.currentGain = nextGain;
      } else {
        if (!armed || entry.playId === undefined) {
          entry.currentGain = 0;
          continue;
        }
        const activeId = entry.playId;
        if (crossfadeMs === 0) {
          entry.track.volume(0, activeId);
          entry.track.stop(activeId);
          entry.playId = undefined;
          entry.currentGain = 0;
        } else {
          entry.track.fade(entry.currentGain, 0, crossfadeMs, activeId);
          entry.currentGain = 0;
          if (entry.stopTimer) {
            clearTimeout(entry.stopTimer);
          }
          entry.stopTimer = setTimeout(() => {
            if (entry.targetWeight <= 0 && entry.playId === activeId) {
              entry.track.stop(activeId);
              entry.playId = undefined;
            }
            entry.stopTimer = undefined;
          }, crossfadeMs + 40);
        }
      }
    }
  }

  private getOrCreateStem(stemId: MusicStemId): StemLayerState {
    const existing = this.stems.get(stemId);
    if (existing) {
      return existing;
    }
    const track = this.trackFactory({
      src: `${this.basePath}/${MUSIC_STEM_FILES[stemId]}`,
      loop: true,
      volume: 0,
      preload: true,
    });
    const entry: StemLayerState = {
      stemId,
      track,
      targetWeight: 0,
      currentGain: 0,
    };
    this.stems.set(stemId, entry);
    return entry;
  }

  private computeMusicChannelGain(): number {
    const settings = this.getSettings();
    const stateLowStimScale =
      this.currentState === 'accusation' || this.currentState === 'contradiction' ? 0.72 : 0.9;
    return computeEffectiveChannelGain('music', settings, stateLowStimScale);
  }
}
