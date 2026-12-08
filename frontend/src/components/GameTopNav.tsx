import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Volume2, VolumeX } from 'lucide-react';
import { useAudioSync } from '../hooks/useAudioSync';
import { useProfileStore } from '../stores/useProfileStore';
import { useSettingsStore } from '../stores/useSettingsStore';

export interface GameTopNavProps {
  title: string;
  subtitle?: string;
  backendOnline?: boolean;
  aiAvailable?: boolean;
}

const GAME_ROUTES = [
  { to: '/cases', label: 'Case Archive' },
  { to: '/sandbox', label: 'Case Studio' },
  { to: '/profile', label: 'Dossier Profile' },
  { to: '/settings', label: 'Settings' },
  { to: '/help', label: 'How to Play & Help' },
  { to: '/credits', label: 'Credits' },
];

/**
 * In-game Bureau navigation bar for secondary screens (/cases, /profile, /settings, /sandbox, /credits).
 * Keeps website marketing chrome completely hidden once inside the game client.
 */
export function GameTopNav({ title, subtitle, backendOnline, aiAvailable }: GameTopNavProps) {
  const location = useLocation();
  const rank = useProfileStore((s) => s.rank);
  const detectiveName = useProfileStore((s) => s.detectiveName);
  const muted = useSettingsStore((s) => s.muted);
  const aiEnabled = useSettingsStore((s) => s.aiEnhancementEnabled);
  const toggleMute = useSettingsStore((s) => s.toggleMute);
  const { playHover, playSelect } = useAudioSync();

  const statusText =
    aiEnabled && aiAvailable
      ? 'GROQ AI READY'
      : backendOnline
        ? 'BUREAU API ONLINE'
        : 'OFFLINE DETERMINISTIC';

  return (
    <header className="border-b border-[var(--border-subtle)] bg-[#0a0b0f]/92 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            to="/menu"
            onMouseEnter={playHover}
            onClick={playSelect}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs uppercase tracking-[0.16em] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--accent-highlight)] hover:border-[var(--border-strong)] transition-colors no-underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Main Menu
          </Link>
          <div>
            <p className="font-mono-code text-[11px] uppercase tracking-[0.2em] text-[var(--accent-primary)]">
              {detectiveName} · {rank}
            </p>
            <h1 className="font-display text-xl tracking-[0.06em]">{title}</h1>
            {subtitle && <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>}
          </div>
        </div>

        <nav aria-label="Bureau navigation" className="flex flex-wrap items-center gap-2">
          {GAME_ROUTES.map((route) => {
            const active = location.pathname === route.to;
            return (
              <Link
                key={route.to}
                to={route.to}
                onMouseEnter={playHover}
                onClick={playSelect}
                aria-current={active ? 'page' : undefined}
                className="px-3 py-1.5 text-xs uppercase tracking-[0.14em] border transition-colors no-underline"
                style={{
                  borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: active ? 'rgba(184, 155, 101, 0.14)' : 'transparent',
                  color: active ? 'var(--accent-highlight)' : 'var(--text-secondary)',
                }}
              >
                {route.label}
              </Link>
            );
          })}

          <span
            className="font-mono-code text-[10px] uppercase tracking-[0.14em] px-2.5 py-1 border border-[var(--border-subtle)] text-[var(--accent-info)]"
            title="Active inference & storage mode"
          >
            {statusText}
          </span>

          <button
            type="button"
            onClick={() => {
              playSelect();
              toggleMute();
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="p-2 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-highlight)] hover:border-[var(--border-strong)] cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </nav>
      </div>
    </header>
  );
}
