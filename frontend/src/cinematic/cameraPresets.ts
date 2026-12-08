export type InterrogationCameraCut =
  'detective_pov' | 'suspect_closeup' | 'table_evidence' | 'wide_shot';

export type SceneCameraPresetId =
  | 'hero_desk'
  | 'bureau_hq'
  | 'mansion_study'
  | 'interrogation_room'
  | 'forensic_lab'
  | 'city_location'
  | InterrogationCameraCut;

export interface CameraPresetConfig {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  idleAmplitude: [number, number, number];
  idleSpeed: number;
  transitionSeconds: number;
}

export const CAMERA_PRESETS: Record<SceneCameraPresetId, CameraPresetConfig> = {
  hero_desk: {
    position: [0.25, 1.58, 2.35],
    lookAt: [-0.2, 1.02, -0.8],
    fov: 42,
    idleAmplitude: [0.06, 0.025, 0.03],
    idleSpeed: 0.28,
    transitionSeconds: 1.35,
  },
  bureau_hq: {
    position: [0.4, 1.72, 3.2],
    lookAt: [0, 1.15, -0.4],
    fov: 44,
    idleAmplitude: [0.04, 0.02, 0.02],
    idleSpeed: 0.24,
    transitionSeconds: 1.15,
  },
  mansion_study: {
    position: [0.15, 1.78, 3.85],
    lookAt: [0, 1.15, -0.6],
    fov: 46,
    idleAmplitude: [0.045, 0.018, 0.02],
    idleSpeed: 0.25,
    transitionSeconds: 1.1,
  },
  interrogation_room: {
    position: [0.1, 1.52, 2.55],
    lookAt: [0, 1.15, -0.85],
    fov: 40,
    idleAmplitude: [0.025, 0.012, 0.01],
    idleSpeed: 0.22,
    transitionSeconds: 0.9,
  },
  forensic_lab: {
    position: [0.35, 1.66, 3.3],
    lookAt: [0, 1.02, -0.4],
    fov: 43,
    idleAmplitude: [0.035, 0.015, 0.02],
    idleSpeed: 0.24,
    transitionSeconds: 1.05,
  },
  city_location: {
    position: [0.2, 1.75, 4.1],
    lookAt: [0, 1.2, -0.8],
    fov: 46,
    idleAmplitude: [0.045, 0.02, 0.02],
    idleSpeed: 0.24,
    transitionSeconds: 1.1,
  },
  detective_pov: {
    position: [0.06, 1.48, 2.25],
    lookAt: [0, 1.18, -0.85],
    fov: 38,
    idleAmplitude: [0.02, 0.012, 0.008],
    idleSpeed: 0.22,
    transitionSeconds: 0.85,
  },
  suspect_closeup: {
    position: [0.18, 1.38, 0.88],
    lookAt: [0, 1.24, -0.85],
    fov: 30,
    idleAmplitude: [0.012, 0.008, 0.005],
    idleSpeed: 0.2,
    transitionSeconds: 0.8,
  },
  table_evidence: {
    position: [-0.42, 1.38, 1.22],
    lookAt: [0, 0.82, 0.05],
    fov: 34,
    idleAmplitude: [0.015, 0.008, 0.01],
    idleSpeed: 0.2,
    transitionSeconds: 0.78,
  },
  wide_shot: {
    position: [2.35, 2.15, 3.4],
    lookAt: [0, 1.05, -0.5],
    fov: 48,
    idleAmplitude: [0.035, 0.015, 0.02],
    idleSpeed: 0.2,
    transitionSeconds: 1.0,
  },
};

export function getCameraPresetConfig(presetId: SceneCameraPresetId): CameraPresetConfig {
  return CAMERA_PRESETS[presetId] ?? CAMERA_PRESETS.hero_desk;
}
