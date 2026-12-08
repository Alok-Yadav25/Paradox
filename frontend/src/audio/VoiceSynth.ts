import {
  AudioSettingsState,
  SpeechProgressEvent,
  SpeechProgressListener,
  SubtitleEvent,
  VoiceProfile,
  clampRange,
  computeEffectiveChannelGain,
} from './types';

export interface SpeechBackend {
  speak(utterance: SpeechSynthesisUtterance): void;
  cancel(): void;
  getVoices?: () => SpeechSynthesisVoice[];
}

export interface VoiceSynthDeps {
  getSettings: () => AudioSettingsState;
  isArmed: () => boolean;
  emitSubtitle: (event: SubtitleEvent) => void;
  speechBackend?: SpeechBackend | null;
  utteranceFactory?: (text: string) => SpeechSynthesisUtterance;
}

/**
 * Optional local browser speech synthesis wrapper with per-character pitch/rate,
 * subtitle emission, and speech progress callbacks (without fake phoneme lip-sync).
 */
export class VoiceSynth {
  private readonly getSettings: () => AudioSettingsState;
  private readonly isArmed: () => boolean;
  private readonly emitSubtitle: (event: SubtitleEvent) => void;
  private readonly customBackend?: SpeechBackend | null;
  private readonly utteranceFactory?: (text: string) => SpeechSynthesisUtterance;

  private readonly progressListeners = new Set<SpeechProgressListener>();
  private activeUtteranceId: string | null = null;
  private activeCharacterId: string | undefined;
  private activeText = '';
  private seqCounter = 0;

  constructor(deps: VoiceSynthDeps) {
    this.getSettings = deps.getSettings;
    this.isArmed = deps.isArmed;
    this.emitSubtitle = deps.emitSubtitle;
    this.customBackend = deps.speechBackend;
    this.utteranceFactory = deps.utteranceFactory;
  }

  public isAvailable(): boolean {
    return this.resolveBackend() !== null && this.resolveUtteranceFactory() !== null;
  }

  public onProgress(listener: SpeechProgressListener): () => void {
    this.progressListeners.add(listener);
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  public speak(text: string, profile?: VoiceProfile): string | null {
    const cleanText = text.trim();
    if (!cleanText) {
      return null;
    }

    this.seqCounter += 1;
    const utteranceId = `voice-${this.seqCounter}`;
    const wordCount = cleanText.split(/\s+/).length;
    const rate = clampRange(profile?.rate ?? 0.96, 0.65, 1.5, 0.96);
    const estimatedDurationMs = Math.max(1200, Math.round((wordCount / (2.4 * rate)) * 1000));

    // Subtitles emit regardless of speechSynthesis availability or mute so deaf/HoH players never miss lines
    this.emitSubtitle({
      id: utteranceId,
      text: profile?.characterName ? `${profile.characterName}: ${cleanText}` : cleanText,
      category: 'voice',
      durationMs: estimatedDurationMs,
      speakerId: profile?.characterId,
      speakerName: profile?.characterName,
      timestamp: Date.now(),
    });

    const settings = this.getSettings();
    const effectiveVolume = computeEffectiveChannelGain('voices', settings);
    if (!this.isArmed() || !settings.voiceSynthesisEnabled || effectiveVolume <= 0) {
      return utteranceId;
    }

    const backend = this.resolveBackend();
    const createUtterance = this.resolveUtteranceFactory();
    if (!backend || !createUtterance) {
      return utteranceId;
    }

    try {
      this.stop();
      const utterance = createUtterance(cleanText);
      utterance.volume = effectiveVolume;
      utterance.pitch = clampRange(profile?.pitch ?? 1.0, 0.5, 1.8, 1.0);
      utterance.rate = rate;
      if (profile?.lang) {
        utterance.lang = profile.lang;
      }

      const preferredVoiceNames = profile?.preferredVoiceNames;
      if (
        preferredVoiceNames &&
        preferredVoiceNames.length > 0 &&
        typeof backend.getVoices === 'function'
      ) {
        const voices = backend.getVoices();
        const match = voices.find((v) =>
          preferredVoiceNames.some((preferred) =>
            v.name.toLowerCase().includes(preferred.toLowerCase()),
          ),
        );
        if (match) {
          utterance.voice = match;
        }
      }

      this.activeUtteranceId = utteranceId;
      this.activeCharacterId = profile?.characterId;
      this.activeText = cleanText;

      utterance.onstart = () => {
        if (this.activeUtteranceId === utteranceId) {
          this.notifyProgress({
            utteranceId,
            characterId: profile?.characterId,
            state: 'start',
            charIndex: 0,
            text: cleanText,
          });
        }
      };

      utterance.onboundary = (event) => {
        if (this.activeUtteranceId === utteranceId) {
          this.notifyProgress({
            utteranceId,
            characterId: profile?.characterId,
            state: 'boundary',
            charIndex: event.charIndex,
            charLength: event.charLength,
            elapsedMs: event.elapsedTime,
            text: cleanText,
          });
        }
      };

      utterance.onend = (event) => {
        if (this.activeUtteranceId === utteranceId) {
          this.activeUtteranceId = null;
          this.activeCharacterId = undefined;
          this.activeText = '';
          this.notifyProgress({
            utteranceId,
            characterId: profile?.characterId,
            state: 'end',
            elapsedMs: event?.elapsedTime,
            text: cleanText,
          });
        }
      };

      utterance.onerror = () => {
        if (this.activeUtteranceId === utteranceId) {
          this.activeUtteranceId = null;
          this.activeCharacterId = undefined;
          this.activeText = '';
          this.notifyProgress({
            utteranceId,
            characterId: profile?.characterId,
            state: 'error',
            text: cleanText,
          });
        }
      };

      backend.speak(utterance);
    } catch {
      this.activeUtteranceId = null;
      this.activeCharacterId = undefined;
      this.activeText = '';
    }

    return utteranceId;
  }

  public stop(): void {
    const previousId = this.activeUtteranceId;
    const previousCharacterId = this.activeCharacterId;
    const previousText = this.activeText;
    this.activeUtteranceId = null;
    this.activeCharacterId = undefined;
    this.activeText = '';

    const backend = this.resolveBackend();
    if (backend) {
      try {
        backend.cancel();
      } catch {
        // Ignore browser cancel quirks
      }
    }

    if (previousId) {
      this.notifyProgress({
        utteranceId: previousId,
        characterId: previousCharacterId,
        state: 'cancelled',
        text: previousText,
      });
    }
  }

  public dispose(): void {
    this.stop();
    this.progressListeners.clear();
  }

  private resolveBackend(): SpeechBackend | null {
    if (this.customBackend !== undefined) {
      return this.customBackend;
    }
    if (typeof window === 'undefined') {
      return null;
    }
    const synth = (window as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
    if (!synth || typeof synth.speak !== 'function' || typeof synth.cancel !== 'function') {
      return null;
    }
    return synth;
  }

  private resolveUtteranceFactory(): ((text: string) => SpeechSynthesisUtterance) | null {
    if (this.utteranceFactory) {
      return this.utteranceFactory;
    }
    if (typeof SpeechSynthesisUtterance === 'undefined') {
      return null;
    }
    return (text: string) => new SpeechSynthesisUtterance(text);
  }

  private notifyProgress(event: SpeechProgressEvent): void {
    for (const listener of this.progressListeners) {
      listener(event);
    }
  }
}
