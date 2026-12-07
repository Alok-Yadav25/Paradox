import { useEffect, useState } from 'react';
import { apiClient } from './services/apiClient';
import { applyDomAccessibilityPreferences, useSettingsStore } from './stores/useSettingsStore';
import { useProfileStore } from './stores/useProfileStore';
import type { ThemePreset } from './game/core/types';

const THEME_OPTIONS: Array<{ id: ThemePreset; label: string }> = [
  { id: 'midnight-noir', label: 'Midnight Noir' },
  { id: 'crimson-incident', label: 'Crimson Incident' },
  { id: 'winter-silence', label: 'Winter Silence' },
  { id: 'archive', label: 'Archive' },
  { id: 'high-contrast', label: 'High Contrast' },
];

export function App() {
  const themePreset = useSettingsStore((s) => s.themePreset);
  const highContrast = useSettingsStore((s) => s.highContrast);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const textScale = useSettingsStore((s) => s.textScale);
  const setThemePreset = useSettingsStore((s) => s.setThemePreset);
  const hydrateSettings = useSettingsStore((s) => s.hydrateSettings);
  const hydrateProfile = useProfileStore((s) => s.hydrateProfile);
  const detectiveRank = useProfileStore((s) => s.rank);

  const [backendOnline, setBackendOnline] = useState(false);

  useEffect(() => {
    void hydrateSettings();
    void hydrateProfile();
    void apiClient.checkHealth().then((status) => setBackendOnline(status.online));
  }, [hydrateSettings, hydrateProfile]);

  useEffect(() => {
    applyDomAccessibilityPreferences({ themePreset, highContrast, reducedMotion, textScale });
  }, [themePreset, highContrast, reducedMotion, textScale]);

  return (
    <div className="min-h-screen flex flex-col justify-between px-6 py-10 max-w-5xl mx-auto">
      <a className="skip-link" href="#main-content">
        Skip to investigation workspace
      </a>

      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="font-mono-code uppercase tracking-[0.2em] text-[var(--accent-primary)]">
            Case System v1.0 · {detectiveRank}
          </p>
          <h1 className="font-display mt-1 font-semibold" style={{ fontSize: 'var(--text-h1)' }}>
            PARADOX — The Art of Deception
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <span
            className="font-mono-code px-3 py-1 rounded border text-xs"
            style={{
              borderColor: backendOnline ? 'var(--accent-info)' : 'var(--border-strong)',
              color: backendOnline ? 'var(--accent-info)' : 'var(--accent-highlight)',
            }}
          >
            {backendOnline ? 'FASTAPI CONNECTED' : 'LOCAL OFFLINE MODE'}
          </span>
        </div>
      </header>

      <main id="main-content" className="my-10 noir-panel-brass p-8">
        <p className="font-editorial italic text-xl text-[var(--accent-highlight)]">
          “Every alibi leaves a fracture in time.”
        </p>
        <p className="mt-4 text-[var(--text-secondary)] max-w-2xl">
          Foundation scaffold active. Shared Draft 2020-12 contracts, deterministic Mulberry32 PRNG,
          typed KnowledgeGraph engine, Dexie IndexedDB persistence, and Section 19 design tokens are
          initialized and ready for investigation modules.
        </p>

        <div
          className="mt-6 flex flex-wrap gap-2"
          role="group"
          aria-label="Atmosphere theme presets"
        >
          {THEME_OPTIONS.map((option) => {
            const active = themePreset === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setThemePreset(option.id)}
                aria-pressed={active}
                className="px-3 py-1.5 rounded text-sm font-medium border transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-interactive)',
                  color: active ? '#0A0B0F' : 'var(--text-primary)',
                  borderColor: active ? 'var(--accent-highlight)' : 'var(--border-subtle)',
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </main>

      <footer className="border-t border-[var(--border-subtle)] pt-4 flex justify-between text-xs text-[var(--text-secondary)] font-mono-code">
        <span>PARADOX FOUNDATION SHELL</span>
        <span>THEME: {themePreset.toUpperCase()}</span>
      </footer>
    </div>
  );
}
