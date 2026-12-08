import type { QualityPreset, ThemePreset } from '../game/core/types';

export const THEME_PRESETS: Array<{
  id: ThemePreset;
  label: string;
  description: string;
  swatches: [string, string, string];
}> = [
  {
    id: 'midnight-noir',
    label: 'Midnight Noir',
    description: 'Obsidian study shadows with aged brass highlights.',
    swatches: ['#0A0B0F', '#B89B65', '#527D87'],
  },
  {
    id: 'crimson-incident',
    label: 'Crimson Incident',
    description: 'Deep crime-scene oxblood and warm amber lamps.',
    swatches: ['#0B080A', '#8F303B', '#E1BA91'],
  },
  {
    id: 'winter-silence',
    label: 'Winter Silence',
    description: 'Cold steel-slate overcast light and pale frost.',
    swatches: ['#090C11', '#527D87', '#8AB3BD'],
  },
  {
    id: 'archive',
    label: 'Archive',
    description: 'Warm parchment sepia & weathered bureau timber.',
    swatches: ['#0D0B09', '#C4A46A', '#E5CFA2'],
  },
  {
    id: 'high-contrast',
    label: 'High Contrast',
    description: 'Pure obsidian contrast with crisp accessible outlines.',
    swatches: ['#000000', '#F2D680', '#6AD2E6'],
  },
];

export const QUALITY_PRESETS: Array<{ id: QualityPreset; label: string; detail: string }> = [
  { id: 'low', label: 'Low', detail: '1x DPR · Postprocessing off · Minimal particles' },
  { id: 'medium', label: 'Medium', detail: '1.25x DPR · Soft shadows · Postprocessing off' },
  { id: 'high', label: 'High', detail: '1.5x DPR · Selective bloom & vignette' },
  { id: 'cinematic', label: 'Cinematic', detail: '2x DPR · Full noir lighting & film grain' },
];
