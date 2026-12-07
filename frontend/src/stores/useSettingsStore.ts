import { create } from 'zustand';
import { loadSettingsFromDb, saveSettingsToDb } from '../persistence/db';
import type { QualityPreset, SettingsRecord, TextScale, ThemePreset } from '../game/core/types';

export type AudioChannel = keyof SettingsRecord['volumes'];

export interface SettingsState extends SettingsRecord {
  hydrated: boolean;
  setThemePreset: (preset: ThemePreset) => void;
  setQualityPreset: (preset: QualityPreset) => void;
  setTextScale: (scale: TextScale) => void;
  setHighContrast: (enabled: boolean) => void;
  setReducedMotion: (enabled: boolean) => void;
  setSubtitlesEnabled: (enabled: boolean) => void;
  setLowStimulationAudio: (enabled: boolean) => void;
  setVoiceSynthesisEnabled: (enabled: boolean) => void;
  setAiEnhancementEnabled: (enabled: boolean) => void;
  setVolume: (channel: AudioChannel, value: number) => void;
  setMuted: (muted: boolean) => void;
  toggleMute: () => void;
  hydrateSettings: () => Promise<void>;
  resetSettings: () => void;
}

const DEFAULT_SETTINGS: SettingsRecord = {
  id: 'user_settings',
  themePreset: 'midnight-noir',
  qualityPreset: 'high',
  textScale: 'md',
  highContrast: false,
  reducedMotion: false,
  subtitlesEnabled: true,
  lowStimulationAudio: false,
  voiceSynthesisEnabled: false,
  aiEnhancementEnabled: false,
  volumes: {
    master: 0.85,
    music: 0.65,
    sfx: 0.8,
    environment: 0.7,
    voices: 0.85,
  },
  muted: false,
};

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function applyDomAccessibilityPreferences(
  settings: Pick<SettingsRecord, 'themePreset' | 'highContrast' | 'reducedMotion' | 'textScale'>,
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', settings.highContrast ? 'high-contrast' : settings.themePreset);
  root.classList.toggle('high-contrast', settings.highContrast);
  root.classList.toggle('reduce-motion', settings.reducedMotion);

  root.classList.remove('text-scale-sm', 'text-scale-md', 'text-scale-lg', 'text-scale-xl');
  root.classList.add(`text-scale-${settings.textScale}`);
}

function extractRecord(state: SettingsState): SettingsRecord {
  return {
    id: 'user_settings',
    themePreset: state.themePreset,
    qualityPreset: state.qualityPreset,
    textScale: state.textScale,
    highContrast: state.highContrast,
    reducedMotion: state.reducedMotion,
    subtitlesEnabled: state.subtitlesEnabled,
    lowStimulationAudio: state.lowStimulationAudio,
    voiceSynthesisEnabled: state.voiceSynthesisEnabled,
    aiEnhancementEnabled: state.aiEnhancementEnabled,
    volumes: state.volumes,
    muted: state.muted,
  };
}

function persistSnapshot(state: SettingsState): void {
  applyDomAccessibilityPreferences(state);
  void saveSettingsToDb(extractRecord(state)).catch(() => {
    // Non-fatal in private browsing or uninitialized test environments.
  });
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  hydrated: false,

  setThemePreset: (themePreset) => {
    set({ themePreset });
    persistSnapshot(get());
  },

  setQualityPreset: (qualityPreset) => {
    set({ qualityPreset });
    persistSnapshot(get());
  },

  setTextScale: (textScale) => {
    set({ textScale });
    persistSnapshot(get());
  },

  setHighContrast: (highContrast) => {
    set({ highContrast });
    persistSnapshot(get());
  },

  setReducedMotion: (reducedMotion) => {
    set({ reducedMotion });
    persistSnapshot(get());
  },

  setSubtitlesEnabled: (subtitlesEnabled) => {
    set({ subtitlesEnabled });
    persistSnapshot(get());
  },

  setLowStimulationAudio: (lowStimulationAudio) => {
    set({ lowStimulationAudio });
    persistSnapshot(get());
  },

  setVoiceSynthesisEnabled: (voiceSynthesisEnabled) => {
    set({ voiceSynthesisEnabled });
    persistSnapshot(get());
  },

  setAiEnhancementEnabled: (aiEnhancementEnabled) => {
    set({ aiEnhancementEnabled });
    persistSnapshot(get());
  },

  setVolume: (channel, value) => {
    const clamped = clampVolume(value);
    set((prev) => ({
      volumes: {
        ...prev.volumes,
        [channel]: clamped,
      },
    }));
    persistSnapshot(get());
  },

  setMuted: (muted) => {
    set({ muted });
    persistSnapshot(get());
  },

  toggleMute: () => {
    set((prev) => ({ muted: !prev.muted }));
    persistSnapshot(get());
  },

  hydrateSettings: async () => {
    try {
      const saved = await loadSettingsFromDb();
      if (saved) {
        set({
          ...DEFAULT_SETTINGS,
          ...saved,
          volumes: {
            ...DEFAULT_SETTINGS.volumes,
            ...saved.volumes,
          },
          hydrated: true,
        });
      } else {
        set({ hydrated: true });
      }
      applyDomAccessibilityPreferences(get());
    } catch {
      set({ hydrated: true });
    }
  },

  resetSettings: () => {
    set({ ...DEFAULT_SETTINGS, hydrated: true });
    persistSnapshot(get());
  },
}));
