import type { TextScale } from '../game/core/types';
import { useSettingsStore } from '../stores/useSettingsStore';
import { QUALITY_PRESETS, THEME_PRESETS } from './themePresets';

const TEXT_SCALES: Array<{ id: TextScale; label: string }> = [
  { id: 'sm', label: 'Compact (90%)' },
  { id: 'md', label: 'Standard (100%)' },
  { id: 'lg', label: 'Large (115%)' },
  { id: 'xl', label: 'Extra Large (130%)' },
];

export interface AccessibilityBarProps {
  compact?: boolean;
}

/**
 * Reusable control strip for atmosphere theme, visual quality, text scale,
 * reduced motion, high contrast, subtitles, and audio mute.
 */
export function AccessibilityBar({ compact = false }: AccessibilityBarProps) {
  const themePreset = useSettingsStore((s) => s.themePreset);
  const qualityPreset = useSettingsStore((s) => s.qualityPreset);
  const textScale = useSettingsStore((s) => s.textScale);
  const highContrast = useSettingsStore((s) => s.highContrast);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const subtitlesEnabled = useSettingsStore((s) => s.subtitlesEnabled);
  const lowStimulationAudio = useSettingsStore((s) => s.lowStimulationAudio);
  const muted = useSettingsStore((s) => s.muted);

  const setThemePreset = useSettingsStore((s) => s.setThemePreset);
  const setQualityPreset = useSettingsStore((s) => s.setQualityPreset);
  const setTextScale = useSettingsStore((s) => s.setTextScale);
  const setHighContrast = useSettingsStore((s) => s.setHighContrast);
  const setReducedMotion = useSettingsStore((s) => s.setReducedMotion);
  const setSubtitlesEnabled = useSettingsStore((s) => s.setSubtitlesEnabled);
  const setLowStimulationAudio = useSettingsStore((s) => s.setLowStimulationAudio);
  const setMuted = useSettingsStore((s) => s.setMuted);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="font-mono-code text-xs uppercase tracking-[0.18em] text-[var(--accent-primary)] mb-2.5">
          Atmosphere Theme
        </p>
        <div
          className={
            compact
              ? 'grid grid-cols-2 sm:grid-cols-3 gap-2'
              : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3'
          }
          role="group"
          aria-label="Atmosphere themes"
        >
          {THEME_PRESETS.map((theme) => {
            const active = themePreset === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={active}
                onClick={() => setThemePreset(theme.id)}
                className="text-left p-3 border transition-colors cursor-pointer flex flex-col gap-1.5"
                style={{
                  borderColor: active ? 'var(--accent-highlight)' : 'var(--border-subtle)',
                  backgroundColor: active ? 'rgba(184, 155, 101, 0.14)' : 'var(--bg-secondary)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {theme.label}
                  </span>
                  <span className="flex items-center gap-1" aria-hidden="true">
                    {theme.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="w-2.5 h-2.5 border border-white/20"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </span>
                </div>
                {!compact && (
                  <span className="text-[11px] text-[var(--text-secondary)] leading-snug">
                    {theme.description}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <p className="font-mono-code text-xs uppercase tracking-[0.18em] text-[var(--accent-primary)] mb-2">
            3D Render Quality
          </p>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Render quality presets">
            {QUALITY_PRESETS.map((q) => {
              const active = qualityPreset === q.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setQualityPreset(q.id)}
                  className="text-left p-2.5 border transition-colors cursor-pointer"
                  style={{
                    borderColor: active ? 'var(--accent-highlight)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'rgba(82, 125, 135, 0.16)' : 'var(--bg-secondary)',
                  }}
                >
                  <div className="text-xs font-semibold">{q.label}</div>
                  {!compact && (
                    <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      {q.detail}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="font-mono-code text-xs uppercase tracking-[0.18em] text-[var(--accent-primary)] mb-2">
            Typography Scale
          </p>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Typography scale">
            {TEXT_SCALES.map((scale) => {
              const active = textScale === scale.id;
              return (
                <button
                  key={scale.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTextScale(scale.id)}
                  className="text-left p-2.5 border text-xs transition-colors cursor-pointer"
                  style={{
                    borderColor: active ? 'var(--accent-highlight)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'rgba(184, 155, 101, 0.14)' : 'var(--bg-secondary)',
                  }}
                >
                  {scale.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {[
          {
            label: 'High Contrast',
            checked: highContrast,
            onToggle: () => setHighContrast(!highContrast),
          },
          {
            label: 'Reduced Motion',
            checked: reducedMotion,
            onToggle: () => setReducedMotion(!reducedMotion),
          },
          {
            label: 'Subtitles',
            checked: subtitlesEnabled,
            onToggle: () => setSubtitlesEnabled(!subtitlesEnabled),
          },
          {
            label: 'Low-Stim Audio',
            checked: lowStimulationAudio,
            onToggle: () => setLowStimulationAudio(!lowStimulationAudio),
          },
          {
            label: 'Mute All Audio',
            checked: muted,
            onToggle: () => setMuted(!muted),
          },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            role="switch"
            aria-checked={item.checked}
            onClick={item.onToggle}
            className="flex items-center justify-between px-3 py-2 border text-xs cursor-pointer transition-colors"
            style={{
              borderColor: item.checked ? 'var(--accent-highlight)' : 'var(--border-subtle)',
              backgroundColor: item.checked ? 'rgba(184, 155, 101, 0.14)' : 'var(--bg-secondary)',
            }}
          >
            <span>{item.label}</span>
            <span className="font-mono-code text-[10px] uppercase tracking-widest text-[var(--accent-highlight)]">
              {item.checked ? 'ON' : 'OFF'}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
