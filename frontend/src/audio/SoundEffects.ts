import {
  AudioSettingsState,
  AudioTrackHandle,
  PlaySfxOptions,
  SFX_CUE_METADATA,
  SfxCueId,
  SpatialPosition,
  SubtitleEvent,
  TrackFactory,
  clampRange,
  clampUnit,
  computeEffectiveChannelGain,
  createHowlerTrackHandle,
  normalizeBasePath,
} from './types';

export interface SoundEffectsDeps {
  basePath?: string;
  trackFactory?: TrackFactory;
  getSettings: () => AudioSettingsState;
  isArmed: () => boolean;
  emitSubtitle: (event: SubtitleEvent) => void;
  getAudioContext?: () => AudioContext | null;
  fetcher?: typeof fetch;
}

/**
 * Manages one-shot sound effects, UI feedback ticks, dramatic stingers,
 * and 3D spatial audio playback using Web Audio PannerNode with Howler fallback.
 */
export class SoundEffects {
  private readonly basePath: string;
  private readonly trackFactory: TrackFactory;
  private readonly getSettings: () => AudioSettingsState;
  private readonly isArmed: () => boolean;
  private readonly emitSubtitle: (event: SubtitleEvent) => void;
  private readonly getAudioContext?: () => AudioContext | null;
  private readonly fetcher?: typeof fetch;

  private readonly tracks = new Map<SfxCueId, AudioTrackHandle>();
  private readonly decodedBuffers = new Map<SfxCueId, AudioBuffer>();
  private readonly pendingDecodes = new Map<SfxCueId, Promise<AudioBuffer | null>>();
  private readonly activeWebAudioNodes = new Set<{
    cueId: SfxCueId;
    source: AudioBufferSourceNode;
    gainNode: GainNode;
    volumeOverride?: number;
  }>();
  private listenerPosition: SpatialPosition = { x: 0, y: 1.4, z: 0 };
  private seqCounter = 0;

  constructor(deps: SoundEffectsDeps) {
    this.basePath = normalizeBasePath(deps.basePath);
    this.trackFactory = deps.trackFactory ?? createHowlerTrackHandle;
    this.getSettings = deps.getSettings;
    this.isArmed = deps.isArmed;
    this.emitSubtitle = deps.emitSubtitle;
    this.getAudioContext = deps.getAudioContext;
    this.fetcher =
      deps.fetcher ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);
  }

  public setListenerPosition(position: SpatialPosition, forward?: SpatialPosition): void {
    this.listenerPosition = { ...position };
    const ctx = this.getAudioContext?.() ?? null;
    if (!ctx?.listener) {
      return;
    }
    try {
      const listener = ctx.listener as AudioListener & {
        setPosition?: (x: number, y: number, z: number) => void;
        setOrientation?: (
          fx: number,
          fy: number,
          fz: number,
          ux: number,
          uy: number,
          uz: number,
        ) => void;
      };
      if (listener.positionX && typeof listener.positionX.setValueAtTime === 'function') {
        const now = ctx.currentTime ?? 0;
        listener.positionX.setValueAtTime(position.x, now);
        listener.positionY.setValueAtTime(position.y, now);
        listener.positionZ.setValueAtTime(position.z, now);
      } else if (typeof listener.setPosition === 'function') {
        listener.setPosition(position.x, position.y, position.z);
      }

      if (forward) {
        if (listener.forwardX && typeof listener.forwardX.setValueAtTime === 'function') {
          const now = ctx.currentTime ?? 0;
          listener.forwardX.setValueAtTime(forward.x, now);
          listener.forwardY.setValueAtTime(forward.y, now);
          listener.forwardZ.setValueAtTime(forward.z, now);
        } else if (typeof listener.setOrientation === 'function') {
          listener.setOrientation(forward.x, forward.y, forward.z, 0, 1, 0);
        }
      }
    } catch {
      // Ignore unsupported listener mutations in partial mocks
    }
  }

  public preload(cueIds: SfxCueId[] = Object.keys(SFX_CUE_METADATA) as SfxCueId[]): void {
    for (const cueId of cueIds) {
      this.getOrCreateTrack(cueId);
    }
  }

  public play(cueId: SfxCueId, options: PlaySfxOptions = {}): string | null {
    const meta = SFX_CUE_METADATA[cueId];
    if (!meta) {
      return null;
    }

    const subtitleId = this.nextEventId(cueId);
    if (!options.suppressSubtitle) {
      this.emitSubtitle({
        id: subtitleId,
        text: options.subtitleText ?? meta.subtitle,
        category: 'sfx',
        durationMs: meta.durationMs,
        timestamp: Date.now(),
      });
    }

    if (!this.isArmed()) {
      return subtitleId;
    }

    const gain = this.computeSfxGain(cueId, options.volume);
    if (gain <= 0) {
      return subtitleId;
    }

    const track = this.getOrCreateTrack(cueId);
    const playId = track.play();
    track.volume(gain, playId);
    if (typeof options.rate === 'number') {
      track.rate(clampRange(options.rate, 0.5, 2.0, 1.0), playId);
    }
    if (typeof options.pan === 'number') {
      track.stereo(clampRange(options.pan, -1, 1, 0), playId);
    }
    return subtitleId;
  }

  public playSpatial(
    cueId: SfxCueId,
    position: SpatialPosition,
    options: PlaySfxOptions = {},
  ): string | null {
    const meta = SFX_CUE_METADATA[cueId];
    if (!meta) {
      return null;
    }

    const subtitleId = this.nextEventId(cueId);
    if (!options.suppressSubtitle) {
      this.emitSubtitle({
        id: subtitleId,
        text: options.subtitleText ?? meta.subtitle,
        category: 'sfx',
        durationMs: meta.durationMs,
        timestamp: Date.now(),
      });
    }

    if (!this.isArmed()) {
      return subtitleId;
    }

    const gain = this.computeSfxGain(cueId, options.volume);
    if (gain <= 0) {
      return subtitleId;
    }

    const usedWebAudio = this.tryPlayWithPannerNode(cueId, position, gain, options);
    if (usedWebAudio) {
      return subtitleId;
    }

    // Fallback: Howler 3D position + relative stereo/distance attenuation
    const track = this.getOrCreateTrack(cueId);
    const playId = track.play();
    const dx = position.x - this.listenerPosition.x;
    const dy = position.y - this.listenerPosition.y;
    const dz = position.z - this.listenerPosition.z;
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const attenuation = 1 / (1 + distance * 0.16);
    track.volume(clampUnit(gain * attenuation, 0), playId);
    if (typeof options.rate === 'number') {
      track.rate(clampRange(options.rate, 0.5, 2.0, 1.0), playId);
    }
    track.pos(position.x, position.y, position.z, playId);
    track.stereo(clampRange(dx / 5, -1, 1, 0), playId);

    // Opportunistically warm Web Audio buffer for subsequent spatial hits
    void this.ensureDecodedBuffer(cueId);
    return subtitleId;
  }

  public stop(cueId: SfxCueId): void {
    this.tracks.get(cueId)?.stop();
    for (const node of [...this.activeWebAudioNodes]) {
      if (node.cueId === cueId) {
        try {
          node.source.stop();
        } catch {
          // Already stopped
        }
        this.activeWebAudioNodes.delete(node);
      }
    }
  }

  public refreshVolumes(): void {
    const ctx = this.getAudioContext?.() ?? null;
    const now = ctx?.currentTime ?? 0;
    for (const node of this.activeWebAudioNodes) {
      const nextGain = this.computeSfxGain(node.cueId, node.volumeOverride);
      try {
        if (node.gainNode.gain && typeof node.gainNode.gain.setValueAtTime === 'function') {
          node.gainNode.gain.setValueAtTime(nextGain, now);
        } else if (node.gainNode.gain) {
          node.gainNode.gain.value = nextGain;
        }
      } catch {
        // Ignore partial mocks
      }
    }
  }

  public dispose(): void {
    for (const node of this.activeWebAudioNodes) {
      try {
        node.source.stop();
      } catch {
        // Ignore
      }
    }
    this.activeWebAudioNodes.clear();
    for (const track of this.tracks.values()) {
      track.stop();
      track.unload();
    }
    this.tracks.clear();
    this.decodedBuffers.clear();
    this.pendingDecodes.clear();
  }

  private computeSfxGain(cueId: SfxCueId, volumeOverride?: number): number {
    const meta = SFX_CUE_METADATA[cueId];
    const settings = this.getSettings();
    const baseGain = computeEffectiveChannelGain('sfx', settings, meta.lowStimScale);
    const override = typeof volumeOverride === 'number' ? clampUnit(volumeOverride, 1) : 1;
    return clampUnit(baseGain * override, 0);
  }

  private getOrCreateTrack(cueId: SfxCueId): AudioTrackHandle {
    const existing = this.tracks.get(cueId);
    if (existing) {
      return existing;
    }
    const meta = SFX_CUE_METADATA[cueId];
    const handle = this.trackFactory({
      src: `${this.basePath}/${meta.filename}`,
      loop: false,
      volume: 1,
      preload: true,
    });
    this.tracks.set(cueId, handle);
    return handle;
  }

  private tryPlayWithPannerNode(
    cueId: SfxCueId,
    position: SpatialPosition,
    gain: number,
    options: PlaySfxOptions,
  ): boolean {
    const ctx = this.getAudioContext?.() ?? null;
    const buffer = this.decodedBuffers.get(cueId);
    if (
      !ctx ||
      !buffer ||
      typeof ctx.createBufferSource !== 'function' ||
      typeof ctx.createPanner !== 'function' ||
      typeof ctx.createGain !== 'function'
    ) {
      return false;
    }

    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      if (typeof options.rate === 'number' && source.playbackRate) {
        source.playbackRate.value = clampRange(options.rate, 0.5, 2.0, 1.0);
      }

      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = options.refDistance ?? 1.2;
      panner.maxDistance = options.maxDistance ?? 24;
      panner.rolloffFactor = options.rolloffFactor ?? 1.2;

      const legacyPanner = panner as PannerNode & {
        setPosition?: (x: number, y: number, z: number) => void;
      };
      if (panner.positionX && typeof panner.positionX.setValueAtTime === 'function') {
        const now = ctx.currentTime ?? 0;
        panner.positionX.setValueAtTime(position.x, now);
        panner.positionY.setValueAtTime(position.y, now);
        panner.positionZ.setValueAtTime(position.z, now);
      } else if (typeof legacyPanner.setPosition === 'function') {
        legacyPanner.setPosition(position.x, position.y, position.z);
      }

      const gainNode = ctx.createGain();
      if (gainNode.gain && typeof gainNode.gain.setValueAtTime === 'function') {
        gainNode.gain.setValueAtTime(gain, ctx.currentTime ?? 0);
      } else if (gainNode.gain) {
        gainNode.gain.value = gain;
      }

      source.connect(panner);
      panner.connect(gainNode);
      gainNode.connect(ctx.destination);
      const activeEntry = {
        cueId,
        source,
        gainNode,
        volumeOverride: options.volume,
      };
      this.activeWebAudioNodes.add(activeEntry);
      source.onended = () => {
        this.activeWebAudioNodes.delete(activeEntry);
      };
      source.start(0);
      return true;
    } catch {
      return false;
    }
  }

  private async ensureDecodedBuffer(cueId: SfxCueId): Promise<AudioBuffer | null> {
    const cached = this.decodedBuffers.get(cueId);
    if (cached) {
      return cached;
    }
    const inFlight = this.pendingDecodes.get(cueId);
    if (inFlight) {
      return inFlight;
    }
    const ctx = this.getAudioContext?.() ?? null;
    const fetcher = this.fetcher;
    if (!ctx || typeof ctx.decodeAudioData !== 'function' || !fetcher) {
      return null;
    }

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const url = `${this.basePath}/${SFX_CUE_METADATA[cueId].filename}`;
        const response = await fetcher(url);
        if (!response.ok) {
          return null;
        }
        const arrayBuffer = await response.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuffer);
        this.decodedBuffers.set(cueId, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.pendingDecodes.delete(cueId);
      }
    })();

    this.pendingDecodes.set(cueId, promise);
    return promise;
  }

  private nextEventId(cueId: SfxCueId): string {
    this.seqCounter += 1;
    return `sfx-${cueId}-${this.seqCounter}`;
  }
}
