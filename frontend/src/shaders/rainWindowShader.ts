import * as THREE from 'three';

export const RAIN_WINDOW_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const RAIN_WINDOW_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec2 vUv;

uniform float uTime;
uniform float uIntensity;
uniform float uOpacity;
uniform float uReducedMotion;
uniform vec3 uColorTint;
uniform vec3 uCityGlow;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float dropLayer(vec2 uv, float t, float scale) {
  vec2 aspect = vec2(2.0, 1.0);
  vec2 st = uv * scale * aspect;
  st.y += t * 0.45;
  vec2 id = floor(st);
  vec2 gv = fract(st) - 0.5;

  float n = hash12(id);
  float phase = n * 6.28318;
  float y = -sin(t + phase) * 0.32;
  float x = (n - 0.5) * 0.48 + sin(gv.y * 8.0 + phase) * 0.06;

  vec2 dropPos = gv - vec2(x, y);
  float d = length(dropPos * vec2(1.0, 0.72));
  float droplet = smoothstep(0.16, 0.03, d);

  // Subtle vertical rain streak tail behind falling droplet
  float trailMask = smoothstep(-0.35, 0.35, gv.y - y);
  float trail = smoothstep(0.06, 0.0, abs(gv.x - x)) * trailMask * 0.55;

  return clamp(droplet + trail, 0.0, 1.0);
}

void main() {
  float motionScale = mix(1.0, 0.0, clamp(uReducedMotion, 0.0, 1.0));
  float t = uTime * motionScale + 12.4;

  // Diagonal rain streaks across outer glass
  vec2 streakUv = vUv;
  streakUv.x += streakUv.y * 0.14;
  float streakCol = floor(streakUv.x * 48.0);
  float streakSeed = hash12(vec2(streakCol, 7.0));
  float streakY = fract(streakUv.y * 2.4 + t * (1.2 + streakSeed * 0.9) + streakSeed);
  float streak = smoothstep(0.18, 0.0, abs(fract(streakUv.x * 48.0) - 0.5))
    * smoothstep(0.0, 0.25, streakY)
    * smoothstep(0.9, 0.25, streakY)
    * (0.35 + 0.65 * streakSeed);

  // Two layered droplet grids on the window pane
  float dropsNear = dropLayer(vUv, t * 0.85, 7.0);
  float dropsFar = dropLayer(vUv + vec2(0.37, 0.19), t * 0.55, 13.0) * 0.7;
  float drops = clamp((dropsNear + dropsFar) * uIntensity, 0.0, 1.0);

  // Distant Vesper City bokeh smear seen through wet glass
  float cityMask = smoothstep(0.05, 0.52, vUv.y) * smoothstep(0.85, 0.25, vUv.y);
  float cityLights =
    smoothstep(0.55, 0.92, sin(vUv.x * 24.0 + drops * 1.4) * cos(vUv.y * 14.0))
    * cityMask;

  // Condensation edge vignette
  vec2 edge = abs(vUv - 0.5) * 2.0;
  float condensation = smoothstep(0.45, 1.0, max(edge.x, edge.y)) * 0.35;

  vec3 glassBase = mix(vec3(0.03, 0.05, 0.08), uColorTint, 0.35 + condensation);
  vec3 highlight = mix(uColorTint * 1.35, uCityGlow, 0.32);

  vec3 color = glassBase
    + uCityGlow * cityLights * 0.34
    + highlight * (drops * 0.52 + streak * 0.32 * uIntensity);

  float alpha = clamp(uOpacity + drops * 0.26 + streak * 0.16 + condensation * 0.2, 0.15, 0.92);
  gl_FragColor = vec4(color, alpha);
}
`;

export interface RainWindowMaterialOptions {
  intensity?: number;
  opacity?: number;
  reducedMotion?: boolean;
  colorTint?: THREE.ColorRepresentation;
  cityGlow?: THREE.ColorRepresentation;
}

export function createRainWindowMaterial(
  options: RainWindowMaterialOptions = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: RAIN_WINDOW_VERTEX_SHADER,
    fragmentShader: RAIN_WINDOW_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: options.intensity ?? 1.0 },
      uOpacity: { value: options.opacity ?? 0.42 },
      uReducedMotion: { value: options.reducedMotion ? 1.0 : 0.0 },
      uColorTint: { value: new THREE.Color(options.colorTint ?? '#527d87') },
      uCityGlow: { value: new THREE.Color(options.cityGlow ?? '#b89b65') },
    },
  });
}
