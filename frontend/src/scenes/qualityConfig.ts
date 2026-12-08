import type { QualityPreset, ThemePreset } from '../game/core/types';

export interface QualityRenderConfig {
  preset: QualityPreset;
  dpr: number | [number, number];
  shadows: boolean;
  postprocessing: boolean;
  bloom: boolean;
  vignette: boolean;
  filmGrain: boolean;
  particleCount: number;
  antialias: boolean;
  frameloop: 'always' | 'demand';
}

export interface QualityConfigOptions {
  reducedMotion?: boolean;
  highContrast?: boolean;
  paused?: boolean;
}

/**
 * Maps QualityPreset + accessibility/pause flags to adaptive R3F rendering configuration.
 * Postprocessing (bloom/vignette/film-grain) is enabled ONLY on 'high' and 'cinematic'.
 */
export function getQualityConfig(
  preset: QualityPreset,
  options: QualityConfigOptions = {},
): QualityRenderConfig {
  const { highContrast = false, paused = false } = options;
  const frameloop: 'always' | 'demand' = paused ? 'demand' : 'always';

  switch (preset) {
    case 'low':
      return {
        preset,
        dpr: 1,
        shadows: false,
        postprocessing: false,
        bloom: false,
        vignette: false,
        filmGrain: false,
        particleCount: 24,
        antialias: false,
        frameloop,
      };
    case 'medium':
      return {
        preset,
        dpr: [1, 1.25],
        shadows: false,
        postprocessing: false,
        bloom: false,
        vignette: false,
        filmGrain: false,
        particleCount: 60,
        antialias: true,
        frameloop,
      };
    case 'cinematic':
      return {
        preset,
        dpr: [1, 2],
        shadows: true,
        postprocessing: !highContrast,
        bloom: !highContrast,
        vignette: !highContrast,
        filmGrain: !highContrast,
        particleCount: 180,
        antialias: true,
        frameloop,
      };
    case 'high':
    default:
      return {
        preset: 'high',
        dpr: [1, 1.75],
        shadows: true,
        postprocessing: !highContrast,
        bloom: !highContrast,
        vignette: !highContrast,
        filmGrain: !highContrast,
        particleCount: 110,
        antialias: true,
        frameloop,
      };
  }
}

export interface ThemeLightingPalette {
  bg: string;
  fog: string;
  keyColor: string;
  fillColor: string;
  rimColor: string;
  accent: string;
  danger: string;
}

export const THEME_LIGHTING_PALETTES: Record<ThemePreset, ThemeLightingPalette> = {
  'midnight-noir': {
    bg: '#0a0b0f',
    fog: '#0f131b',
    keyColor: '#d7be91',
    fillColor: '#527d87',
    rimColor: '#b89b65',
    accent: '#b89b65',
    danger: '#8f303b',
  },
  'crimson-incident': {
    bg: '#0b080a',
    fog: '#140c10',
    keyColor: '#e1ba91',
    fillColor: '#8f303b',
    rimColor: '#c48a5e',
    accent: '#c48a5e',
    danger: '#a63644',
  },
  'winter-silence': {
    bg: '#090c11',
    fog: '#0f1620',
    keyColor: '#c6dce2',
    fillColor: '#527d87',
    rimColor: '#8ab3bd',
    accent: '#8ab3bd',
    danger: '#9b3a45',
  },
  archive: {
    bg: '#0d0b09',
    fog: '#16120d',
    keyColor: '#e5cfa2',
    fillColor: '#6f6554',
    rimColor: '#c4a46a',
    accent: '#c4a46a',
    danger: '#94373f',
  },
  'high-contrast': {
    bg: '#050608',
    fog: '#050608',
    keyColor: '#fff0b3',
    fillColor: '#6ad2e6',
    rimColor: '#f2d680',
    accent: '#f2d680',
    danger: '#ff5c6c',
  },
};

export function getThemeLightingPalette(themePreset: ThemePreset): ThemeLightingPalette {
  return THEME_LIGHTING_PALETTES[themePreset] ?? THEME_LIGHTING_PALETTES['midnight-noir'];
}
