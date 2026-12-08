import { CreatorCredit } from '../components/CreatorCredit';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Volume2, VolumeX } from 'lucide-react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import type { SaveGameFile, ThemePreset } from '../game/core/types';
import { resolveCaseFromSave } from '../hooks/resolveCaseFromSave';
import { useAudioSync } from '../hooks/useAudioSync';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { listValidSaves } from '../persistence/db';
import { SceneViewport } from '../scenes/SceneViewport';
import { useGameStore } from '../stores/useGameStore';
import { useProfileStore } from '../stores/useProfileStore';
import { useSettingsStore } from '../stores/useSettingsStore';

interface MenuEntry {
  id: string;
  label: string;
  sublabel: string;
  atmosphere: ThemePreset;
  route?: string;
  action?: () => void;
  disabled?: boolean;
}

/**
 * Dedicated Game Main Menu (Section 21).
 * Website marketing chrome is completely hidden; 3D backdrop shifts subtle
 * lighting atmosphere on menu option focus/hover with metallic audio cues.
 */
export function MainMenuPage() {
  const navigate = useNavigate();
  const restoreFromSave = useGameStore((s) => s.restoreFromSave);
  const customCasePacks = useProfileStore((s) => s.customCasePacks);
  const rank = useProfileStore((s) => s.rank);
  const detectiveName = useProfileStore((s) => s.detectiveName);
  const savedTheme = useSettingsStore((s) => s.themePreset);
  const muted = useSettingsStore((s) => s.muted);
  const toggleMute = useSettingsStore((s) => s.toggleMute);
  const { reducedMotion } = useReducedMotion();

  const { playHover, playSelect } = useAudioSync({
    musicState: 'main_menu',
    officeAmbience: true,
  });

  const [resumeError, setResumeError] = useState<string | null>(null);
  const [latestSave, setLatestSave] = useState<SaveGameFile | null>(null);
  const [hoveredId, setHoveredId] = useState<string>('new');

  useEffect(() => {
    void listValidSaves()
      .then((res) => {
        if (res.saves.length > 0) {
          setLatestSave(res.saves[0]!);
        }
      })
      .catch(() => {});
  }, []);

  const handleContinueInvestigation = async () => {
    playSelect();
    if (!latestSave) {
      navigate('/cases?mode=saves');
      return;
    }
    try {
      const caseDef = await resolveCaseFromSave(latestSave, customCasePacks);
      restoreFromSave(caseDef, latestSave);
      navigate('/play');
    } catch (error) {
      setResumeError(
        error instanceof Error ? error.message : 'This checkpoint could not be restored.',
      );
    }
  };

  const menuEntries: MenuEntry[] = [
    {
      id: 'new',
      label: 'New Investigation',
      sublabel: 'Launch Chapters I–VI or seeded mysteries',
      atmosphere: savedTheme,
      route: '/cases?mode=story',
    },
    {
      id: 'continue',
      label: 'Continue Investigation',
      sublabel: latestSave
        ? `${latestSave.caseTitle} · ${new Date(latestSave.savedAt).toLocaleDateString()}`
        : 'No checkpoint on file — open Saved Vault',
      atmosphere: 'archive',
      action: () => void handleContinueInvestigation(),
    },
    {
      id: 'archive',
      label: 'Case Archive',
      sublabel: 'Story chapters, Infinite seeds & Cold Case files',
      atmosphere: 'archive',
      route: '/cases',
    },
    {
      id: 'daily',
      label: 'Daily Mystery',
      sublabel: 'Global UTC daily seed challenge & streak log',
      atmosphere: 'winter-silence',
      route: '/cases?mode=daily',
    },
    {
      id: 'profile',
      label: 'Detective Profile',
      sublabel: `${detectiveName} · ${rank}`,
      atmosphere: 'midnight-noir',
      route: '/profile',
    },
    {
      id: 'settings',
      label: 'Settings',
      sublabel: 'Atmosphere, quality, audio mixing, accessibility & AI',
      atmosphere: 'crimson-incident',
      route: '/settings',
    },
    {
      id: 'help',
      label: 'How to Play & Help',
      sublabel: 'Field guide, controls, and spoiler-free advice',
      atmosphere: 'archive',
      route: '/help',
    },
    {
      id: 'credits',
      label: 'Credits',
      sublabel: 'Asset provenance, local audio DSP & font licenses',
      atmosphere: 'archive',
      route: '/credits',
    },
  ];

  const activeEntry = menuEntries.find((m) => m.id === hoveredId) ?? menuEntries[0]!;

  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-hidden bg-[#0a0b0f] text-[var(--text-primary)]">
      {/* Fullscreen 3D Bureau Backdrop */}
      <div className="absolute inset-0 z-0" aria-hidden="true">
        <ErrorBoundary compact fallbackTitle="Menu Scene Backdrop">
          <SceneViewport
            sceneId="hero_desk"
            interactive={false}
            showHotspotBar={false}
            themePreset={activeEntry.atmosphere}
            reducedMotion={reducedMotion}
            className="h-full w-full"
          />
        </ErrorBoundary>
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, rgba(8,9,13,0.94) 0%, rgba(10,11,15,0.72) 48%, rgba(10,11,15,0.34) 100%)',
          }}
        />
      </div>

      {/* Top Subtle Status Strip */}
      <div className="relative z-10 px-6 sm:px-12 pt-6 flex items-center justify-between">
        <div>
          <p className="font-mono-code text-[11px] uppercase tracking-[0.26em] text-[var(--accent-primary)]">
            Bureau of Paradoxes · Vesper City
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              playSelect();
              toggleMute();
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="p-2 border border-[var(--border-subtle)] bg-[#0a0b0f]/75 text-[var(--text-secondary)] hover:text-[var(--accent-highlight)] cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Main Typographic Menu */}
      <main id="main-content" className="relative z-10 px-6 sm:px-12 py-10 max-w-2xl">
        <div className="mb-10">
          <h1
            className="font-display font-semibold tracking-[0.08em]"
            style={{ fontSize: 'var(--text-h1)' }}
          >
            PARADOX
          </h1>
          <p className="font-editorial italic text-xl text-[var(--accent-highlight)] mt-1">
            The Art of Deception
          </p>
        </div>

        {resumeError && (
          <p role="alert" className="text-sm text-[var(--accent-highlight)] mb-4">
            {resumeError}
          </p>
        )}
        <nav aria-label="Main game menu" className="flex flex-col gap-1.5">
          {menuEntries.map((entry) => {
            const focused = hoveredId === entry.id;
            const handleActivate = () => {
              if (entry.action) {
                entry.action();
              } else if (entry.route) {
                playSelect();
                navigate(entry.route);
              }
            };

            return (
              <button
                key={entry.id}
                type="button"
                onMouseEnter={() => {
                  setHoveredId(entry.id);
                  playHover();
                }}
                onFocus={() => setHoveredId(entry.id)}
                onClick={handleActivate}
                className="group relative text-left py-2.5 px-3 border-l-2 transition-colors cursor-pointer bg-transparent"
                style={{
                  borderColor: focused ? 'var(--accent-highlight)' : 'transparent',
                }}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-4">
                  <span
                    className="font-display text-lg sm:text-xl tracking-[0.06em] transition-colors"
                    style={{
                      color: focused ? 'var(--accent-highlight)' : 'var(--text-primary)',
                    }}
                  >
                    {entry.label}
                  </span>
                  <span className="font-mono-code text-[11px] text-[var(--text-secondary)]">
                    {entry.sublabel}
                  </span>
                </div>

                {/* Animated Antique Gold Underline */}
                {focused && (
                  <motion.div
                    layoutId={reducedMotion ? undefined : 'main-menu-gold-underline'}
                    className="h-[1px] mt-1.5 bg-[var(--accent-primary)]"
                    initial={reducedMotion ? false : { scaleX: 0.25, opacity: 0.5 }}
                    animate={{ scaleX: 1, opacity: 1 }}
                    transition={{ duration: reducedMotion ? 0 : 0.22 }}
                  />
                )}
              </button>
            );
          })}
        </nav>
      </main>

      {/* Bottom Discrete Links */}
      <footer className="relative z-10 px-6 sm:px-12 pb-6 flex flex-wrap items-center justify-between gap-4 text-xs font-mono-code text-[var(--text-secondary)]">
        <div className="flex flex-wrap gap-5">
          <Link
            to="/sandbox"
            onMouseEnter={playHover}
            onClick={playSelect}
            className="hover:text-[var(--accent-highlight)] no-underline"
          >
            Sandbox Case Studio
          </Link>
          <Link
            to="/"
            onMouseEnter={playHover}
            onClick={playSelect}
            className="hover:text-[var(--accent-highlight)] no-underline"
          >
            Public Showcase
          </Link>
        </div>
        <CreatorCredit />
      </footer>
    </div>
  );
}
