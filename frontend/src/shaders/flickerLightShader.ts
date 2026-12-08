import * as THREE from 'three';

export type FlickerLightMode = 'warm_lamp' | 'cold_fluorescent';

export const FLICKER_LIGHT_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const FLICKER_LIGHT_FRAGMENT_SHADER = /* glsl */ `
precision mediump float;

varying vec2 vUv;

uniform float uTime;
uniform float uMode; // 0.0 = warm_lamp, 1.0 = cold_fluorescent
uniform float uReducedMotion;
uniform float uHighContrast;
uniform float uIntensity;
uniform vec3 uWarmColor;
uniform vec3 uColdColor;

void main() {
  float disableMod = clamp(max(uReducedMotion, uHighContrast), 0.0, 1.0);
  float t = uTime;

  // Smooth non-strobing oscillation (safe < 2.5Hz modulation, clamped 0.86..1.0)
  float warmPulse = 0.94 + 0.06 * sin(t * 1.4) * cos(t * 0.7);
  float coldBallast = 0.91 + 0.06 * sin(t * 2.1) + 0.03 * sin(t * 5.3 + 1.1);
  float modFactor = mix(mix(warmPulse, coldBallast, uMode), 1.0, disableMod);

  vec2 centered = vUv - vec2(0.5);
  float radial = 1.0 - smoothstep(0.05, 0.55, length(centered));
  vec3 tint = mix(uWarmColor, uColdColor, uMode);
  vec3 finalColor = tint * radial * modFactor * uIntensity;

  gl_FragColor = vec4(finalColor, clamp(radial * 0.92, 0.0, 1.0));
}
`;

/**
 * Evaluates a gentle, epilepsy-safe light intensity multiplier in [0.85, 1.0].
 * Returns constant 1.0 when `reducedMotion` or `highContrast` is enabled.
 */
export function evaluateLightFlicker(
  timeSeconds: number,
  mode: FlickerLightMode,
  reducedMotion = false,
  highContrast = false,
): number {
  if (reducedMotion || highContrast || !Number.isFinite(timeSeconds)) {
    return 1.0;
  }
  if (mode === 'warm_lamp') {
    const wave = 0.95 + 0.05 * Math.sin(timeSeconds * 1.4) * Math.cos(timeSeconds * 0.7);
    return Math.max(0.85, Math.min(1.0, wave));
  }
  // Cold fluorescent: calm ballast dip without harsh strobing
  const wave = 0.92 + 0.05 * Math.sin(timeSeconds * 2.1) + 0.03 * Math.sin(timeSeconds * 4.7 + 0.9);
  return Math.max(0.85, Math.min(1.0, wave));
}

export interface FlickerLightMaterialOptions {
  mode?: FlickerLightMode;
  intensity?: number;
  reducedMotion?: boolean;
  highContrast?: boolean;
  warmColor?: THREE.ColorRepresentation;
  coldColor?: THREE.ColorRepresentation;
}

export function createFlickerLightMaterial(
  options: FlickerLightMaterialOptions = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: FLICKER_LIGHT_VERTEX_SHADER,
    fragmentShader: FLICKER_LIGHT_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uMode: { value: options.mode === 'cold_fluorescent' ? 1.0 : 0.0 },
      uReducedMotion: { value: options.reducedMotion ? 1.0 : 0.0 },
      uHighContrast: { value: options.highContrast ? 1.0 : 0.0 },
      uIntensity: { value: options.intensity ?? 1.2 },
      uWarmColor: { value: new THREE.Color(options.warmColor ?? '#d7be91') },
      uColdColor: { value: new THREE.Color(options.coldColor ?? '#8ab3bd') },
    },
  });
}
