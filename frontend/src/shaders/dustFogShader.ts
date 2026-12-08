import * as THREE from 'three';

export const DUST_MOTES_VERTEX_SHADER = /* glsl */ `
attribute float aScale;
attribute float aPhase;

uniform float uTime;
uniform float uPixelRatio;
uniform float uReducedMotion;

varying float vAlpha;
varying float vPhase;

void main() {
  vPhase = aPhase;
  float motion = mix(1.0, 0.0, clamp(uReducedMotion, 0.0, 1.0));
  float t = uTime * motion;

  vec3 pos = position;
  pos.x += sin(t * 0.35 + aPhase * 6.28318) * 0.14;
  pos.y += mod(t * 0.06 + aPhase, 1.0) * 0.18 - 0.09;
  pos.z += cos(t * 0.28 + aPhase * 4.5) * 0.12;

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float dist = max(1.0, -mvPosition.z);
  gl_PointSize = clamp(aScale * uPixelRatio * (5.0 / dist), 0.6, 3.5);
  vAlpha = 0.12 + 0.24 * (0.5 + 0.5 * sin(t * 0.9 + aPhase * 9.0));
}
`;

export const DUST_MOTES_FRAGMENT_SHADER = /* glsl */ `
precision mediump float;

uniform vec3 uColor;
uniform float uOpacity;

varying float vAlpha;
varying float vPhase;

void main() {
  vec2 centered = gl_PointCoord - vec2(0.5);
  float dist = length(centered);
  if (dist > 0.5) discard;

  float soft = smoothstep(0.5, 0.04, dist);
  vec3 warmTint = mix(uColor, vec3(0.92, 0.85, 0.72), fract(vPhase * 3.17) * 0.45);
  gl_FragColor = vec4(warmTint, soft * vAlpha * uOpacity);
}
`;

export const VOLUMETRIC_FOG_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const VOLUMETRIC_FOG_FRAGMENT_SHADER = /* glsl */ `
precision mediump float;

varying vec2 vUv;

uniform float uTime;
uniform float uReducedMotion;
uniform float uDensity;
uniform vec3 uColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  float motion = mix(1.0, 0.0, clamp(uReducedMotion, 0.0, 1.0));
  float t = uTime * 0.08 * motion;

  float n1 = valueNoise(vUv * 3.2 + vec2(t, -t * 0.4));
  float n2 = valueNoise(vUv * 6.5 + vec2(-t * 0.7, t * 0.5));
  float mist = n1 * 0.65 + n2 * 0.35;

  // Soft vertical beam falloff
  float beam = smoothstep(0.0, 0.45, vUv.x) * smoothstep(1.0, 0.55, vUv.x);
  float verticalFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.1, vUv.y);

  float alpha = mist * beam * verticalFade * uDensity;
  gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.42));
}
`;

export interface DustMotesBufferData {
  positions: Float32Array;
  scales: Float32Array;
  phases: Float32Array;
}

export function createDustPositions(
  count: number,
  bounds: [number, number, number] = [6, 3.2, 5],
  seed = 1928,
): DustMotesBufferData {
  const safeCount = Math.max(1, Math.floor(count));
  const positions = new Float32Array(safeCount * 3);
  const scales = new Float32Array(safeCount);
  const phases = new Float32Array(safeCount);

  let s = seed >>> 0;
  const nextRand = (): number => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = 0; i < safeCount; i++) {
    positions[i * 3] = (nextRand() - 0.5) * bounds[0];
    positions[i * 3 + 1] = nextRand() * bounds[1];
    positions[i * 3 + 2] = (nextRand() - 0.5) * bounds[2];
    scales[i] = 0.65 + nextRand() * 1.45;
    phases[i] = nextRand();
  }

  return { positions, scales, phases };
}

export interface DustMotesMaterialOptions {
  color?: THREE.ColorRepresentation;
  opacity?: number;
  pixelRatio?: number;
  reducedMotion?: boolean;
}

export function createDustMotesMaterial(
  options: DustMotesMaterialOptions = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: DUST_MOTES_VERTEX_SHADER,
    fragmentShader: DUST_MOTES_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: options.pixelRatio ?? 1 },
      uReducedMotion: { value: options.reducedMotion ? 1.0 : 0.0 },
      uColor: { value: new THREE.Color(options.color ?? '#d7be91') },
      uOpacity: { value: options.opacity ?? 0.65 },
    },
  });
}

export interface VolumetricFogMaterialOptions {
  color?: THREE.ColorRepresentation;
  density?: number;
  reducedMotion?: boolean;
}

export function createVolumetricFogMaterial(
  options: VolumetricFogMaterialOptions = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VOLUMETRIC_FOG_VERTEX_SHADER,
    fragmentShader: VOLUMETRIC_FOG_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uReducedMotion: { value: options.reducedMotion ? 1.0 : 0.0 },
      uDensity: { value: options.density ?? 0.24 },
      uColor: { value: new THREE.Color(options.color ?? '#527d87') },
    },
  });
}
