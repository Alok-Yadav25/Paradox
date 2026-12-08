export { AudioEngine } from './AudioEngine';
export type { AudioEngineOptions, ExternalAudioSettingsPatch } from './AudioEngine';

export { AdaptiveMusicEngine, MUSIC_STATE_MIXES } from './AdaptiveMusicEngine';
export type { AdaptiveMusicEngineDeps } from './AdaptiveMusicEngine';

export { EnvironmentAudio } from './EnvironmentAudio';
export type { EnvironmentAudioDeps } from './EnvironmentAudio';

export { SoundEffects } from './SoundEffects';
export type { SoundEffectsDeps } from './SoundEffects';

export { VoiceSynth } from './VoiceSynth';
export type { SpeechBackend, VoiceSynthDeps } from './VoiceSynth';

export {
  DEFAULT_AUDIO_BASE_PATH,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_SPATIAL_POSITIONS,
  ENVIRONMENT_CUE_METADATA,
  MUSIC_STEM_FILES,
  SFX_CUE_METADATA,
  clampRange,
  clampUnit,
  computeEffectiveChannelGain,
  createHowlerTrackHandle,
  createNoopTrackHandle,
  getGlobalAudioContext,
  normalizeBasePath,
} from './types';

export type {
  AudioChannel,
  AudioCueMetadata,
  AudioSettingsState,
  AudioTrackConfig,
  AudioTrackHandle,
  AudioVolumes,
  EnvironmentCueId,
  MusicState,
  MusicStateChangeEvent,
  MusicStateListener,
  MusicStemId,
  PlaySfxOptions,
  SfxCueId,
  SpatialPosition,
  SpeechProgressEvent,
  SpeechProgressListener,
  SpeechProgressState,
  SubtitleCategory,
  SubtitleEvent,
  SubtitleListener,
  TrackFactory,
  VoiceProfile,
} from './types';

import { AudioEngine } from './AudioEngine';

export const audioEngine = new AudioEngine();
