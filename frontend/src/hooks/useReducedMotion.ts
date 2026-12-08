import { useEffect, useState } from 'react';
import { useSettingsStore } from '../stores/useSettingsStore';

export type MotionConfigMode = 'always' | 'user' | 'never';

/**
 * Tracks both the explicit in-game Reduced Motion toggle and the OS/browser
 * `prefers-reduced-motion: reduce` media query.
 */
export function useReducedMotion(): {
  reducedMotion: boolean;
  osPrefersReducedMotion: boolean;
  motionConfigMode: MotionConfigMode;
} {
  const settingsReduced = useSettingsStore((s) => s.reducedMotion);
  const [osPrefers, setOsPrefers] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    let mediaQuery: MediaQueryList;
    try {
      mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    } catch {
      return;
    }

    const onChange = (event: MediaQueryListEvent): void => {
      setOsPrefers(event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', onChange);
      return () => {
        mediaQuery.removeEventListener('change', onChange);
      };
    }

    mediaQuery.addListener(onChange);
    return () => {
      mediaQuery.removeListener(onChange);
    };
  }, []);

  const reducedMotion = settingsReduced || osPrefers;
  return {
    reducedMotion,
    osPrefersReducedMotion: osPrefers,
    motionConfigMode: settingsReduced ? 'always' : 'user',
  };
}
