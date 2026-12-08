import { useCallback, useEffect } from 'react';
import { audioEngine, type MusicState, type SfxCueId } from '../audio';
import { useSettingsStore } from '../stores/useSettingsStore';

export interface AudioSyncOptions {
  musicState?: MusicState;
  paused?: boolean;
  officeAmbience?: boolean;
}

/**
 * Synchronizes `useSettingsStore` audio preferences, autoplay gesture arming,
 * pause ducking, and optional adaptive music/environment state with `audioEngine`.
 */
export function useAudioSync(options: AudioSyncOptions = {}): {
  playHover: () => void;
  playSelect: () => void;
  playCue: (cue: SfxCueId) => void;
  armAudio: () => void;
} {
  const volumes = useSettingsStore((s) => s.volumes);
  const muted = useSettingsStore((s) => s.muted);
  const lowStimulationAudio = useSettingsStore((s) => s.lowStimulationAudio);
  const subtitlesEnabled = useSettingsStore((s) => s.subtitlesEnabled);
  const voiceSynthesisEnabled = useSettingsStore((s) => s.voiceSynthesisEnabled);

  useEffect(() => {
    const detach = audioEngine.attachGestureListeners();
    return () => {
      detach();
    };
  }, []);

  useEffect(() => {
    audioEngine.syncFromSettings({
      volumes,
      muted,
      lowStimulationAudio,
      subtitlesEnabled,
      voiceSynthesisEnabled,
    });
  }, [volumes, muted, lowStimulationAudio, subtitlesEnabled, voiceSynthesisEnabled]);

  useEffect(() => {
    if (options.paused !== undefined) {
      audioEngine.setPaused(options.paused);
    }
    return () => {
      if (options.paused) {
        audioEngine.setPaused(false);
      }
    };
  }, [options.paused]);

  useEffect(() => {
    if (options.musicState) {
      audioEngine.setMusicState(options.musicState);
    }
  }, [options.musicState]);

  useEffect(() => {
    if (options.officeAmbience) {
      audioEngine.startOfficeAmbience();
      return () => {
        audioEngine.stopAllEnvironment(500);
      };
    }
    return undefined;
  }, [options.officeAmbience]);

  const armAudio = useCallback(() => {
    void audioEngine.arm();
  }, []);

  const playHover = useCallback(() => {
    audioEngine.playSfx('ui_hover', { suppressSubtitle: true });
  }, []);

  const playSelect = useCallback(() => {
    void audioEngine.arm();
    audioEngine.playSfx('ui_select', { suppressSubtitle: true });
  }, []);

  const playCue = useCallback((cue: SfxCueId) => {
    void audioEngine.arm();
    audioEngine.playSfx(cue);
  }, []);

  return {
    playHover,
    playSelect,
    playCue,
    armAudio,
  };
}
