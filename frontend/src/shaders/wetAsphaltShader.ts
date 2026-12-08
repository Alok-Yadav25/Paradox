import * as THREE from 'three';

export const WET_ASPHALT_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const WET_ASPHALT_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec2 vUv;

uniform float uTime;
uniform float uReducedMotion;
uniform float uRainDensity;
uniform vec3 uAsphaltColor;
uniform vec3 uReflectionWarm;
uniform vec3 uReflectionCool;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float rippleCell(vec2 uv, float t, float scale) {
  vec2 st = uv * scale;
  vec2 id = floor(st);
  vec2 gv = fract(st) - 0.5;
  float seed = hash21(id);
  float age = fract(t * 0.75 + seed);

  vec2 center = (vec2(seed, fract(seed * 17.3)) - 0.5) * 0.35;
  float dist = length(gv - center);
  float radius = age * 0.46;
  float ring = smoothstep(0.055, 0.0, abs(dist - radius));
  float fade = (1.0 - age) * smoothstep(0.0, 0.12, age);

  return ring * fade;
}

void main() {
  float motion = mix(1.0, 0.0, clamp(uReducedMotion, 0.0, 1.0));
  float t = uTime * motion + 4.2;

  float grain = hash21(floor(vUv * 180.0)) * 0.08;
  float r1 = rippleCell(vUv, t, 8.0);
  float r2 = rippleCell(vUv + vec2(0.41, 0.67), t * 1.15, 14.0) * 0.65;
  float ripples = clamp((r1 + r2) * uRainDensity, 0.0, 1.0);

  // Puddle sheen zones
  float puddleMask = smoothstep(0.32, 0.74, sin(vUv.x * 5.2 + 0.6) * cos(vUv.y * 4.7) * 0.5 + 0.5);

  // Stretched vertical streetlamp & neon window reflection streaks across puddles
  float warmStreak = exp(-pow((vUv.x - 0.34 + ripples * 0.03) * 9.0, 2.0));
  float coolStreak = exp(-pow((vUv.x - 0.68 - ripples * 0.025) * 8.0, 2.0));

  vec3 base = uAsphaltColor + vec3(grain * (1.0 - puddleMask * 0.6));
  vec3 reflections = (uReflectionWarm * warmStreak * 0.42 + uReflectionCool * coolStreak * 0.38)
    * (0.35 + 0.65 * puddleMask);
  vec3 rippleHighlight = mix(uReflectionCool, uReflectionWarm, 0.45) * ripples * (0.45 + 0.55 * puddleMask);

  vec3 finalColor = base + reflections + rippleHighlight;
  gl_FragColor = vec4(finalColor, 1.0);
}
`;

export interface WetAsphaltMaterialOptions {
  asphaltColor?: THREE.ColorRepresentation;
  reflectionWarm?: THREE.ColorRepresentation;
  reflectionCool?: THREE.ColorRepresentation;
  rainDensity?: number;
  reducedMotion?: boolean;
}

export function createWetAsphaltMaterial(
  options: WetAsphaltMaterialOptions = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: WET_ASPHALT_VERTEX_SHADER,
    fragmentShader: WET_ASPHALT_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uReducedMotion: { value: options.reducedMotion ? 1.0 : 0.0 },
      uRainDensity: { value: options.rainDensity ?? 1.0 },
      uAsphaltColor: { value: new THREE.Color(options.asphaltColor ?? '#0d1016') },
      uReflectionWarm: { value: new THREE.Color(options.reflectionWarm ?? '#b89b65') },
      uReflectionCool: { value: new THREE.Color(options.reflectionCool ?? '#527d87') },
    },
  });
}
