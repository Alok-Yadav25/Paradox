import { useEffect, useState } from 'react';
import { audioEngine, type SubtitleCategory, type SubtitleEvent } from '../audio';
import { useSettingsStore } from '../stores/useSettingsStore';

interface ActiveSubtitle extends SubtitleEvent {
  expiresAt: number;
}

const CATEGORY_LABEL: Record<SubtitleCategory, string> = {
  sfx: 'SFX',
  environment: 'AMB',
  voice: 'VOICE',
  music: 'SCORE',
};

/**
 * Accessible live subtitle banner listening to `audioEngine.onSubtitle`
 * whenever subtitles are enabled in `useSettingsStore`.
 */
export function SubtitleBanner() {
  const subtitlesEnabled = useSettingsStore((s) => s.subtitlesEnabled);
  const [cues, setCues] = useState<ActiveSubtitle[]>([]);

  useEffect(() => {
    if (!subtitlesEnabled) {
      return undefined;
    }

    const unsubscribe = audioEngine.onSubtitle((event) => {
      const clampedDuration = Math.max(1800, Math.min(7000, event.durationMs || 2600));
      const nextCue: ActiveSubtitle = {
        ...event,
        expiresAt: Date.now() + clampedDuration,
      };
      setCues((prev) => [...prev.filter((item) => item.id !== event.id).slice(-1), nextCue]);
    });

    const timer = window.setInterval(() => {
      const now = Date.now();
      setCues((prev) => prev.filter((item) => item.expiresAt > now));
    }, 350);

    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, [subtitlesEnabled]);

  if (!subtitlesEnabled || cues.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      data-testid="subtitle-banner"
      className="fixed bottom-40 left-1/2 -translate-x-1/2 z-40 pointer-events-none max-w-xl w-[calc(100%-2rem)] flex flex-col items-center gap-1.5"
    >
      {cues.map((cue) => (
        <div
          key={cue.id}
          className="px-4 py-2 bg-[#0a0b0f]/90 border border-[var(--border-strong)] backdrop-blur-md text-center shadow-[0_8px_24px_rgba(0,0,0,0.75)]"
        >
          <span className="font-mono-code text-[10px] uppercase tracking-[0.18em] text-[var(--accent-primary)] mr-2">
            [{CATEGORY_LABEL[cue.category]}]
          </span>
          {cue.speakerName && (
            <span className="font-semibold text-xs text-[var(--accent-highlight)] mr-1.5">
              {cue.speakerName}:
            </span>
          )}
          <span className="text-sm text-[var(--text-primary)]">{cue.text}</span>
        </div>
      ))}
    </div>
  );
}
