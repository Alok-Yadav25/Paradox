import { useEffect, useState } from 'react';

export type SceneTransitionKind = 'doorway' | 'focus' | 'fade';

export interface SceneTransitionOverlayProps {
  active: boolean;
  label?: string;
  kind?: SceneTransitionKind;
  reducedMotion?: boolean;
  durationMs?: number;
  onComplete?: () => void;
  onSkip?: () => void;
}

export function SceneTransitionOverlay({
  active,
  label = 'Entering Scene',
  kind = 'doorway',
  reducedMotion = false,
  durationMs = 700,
  onComplete,
  onSkip,
}: SceneTransitionOverlayProps) {
  const token = `${label}:${kind}:${durationMs}`;
  const [dismissedToken, setDismissedToken] = useState<string | null>(null);
  const visible = active && dismissedToken !== token;

  useEffect(() => {
    if (!active || dismissedToken === token) {
      return;
    }
    const delay = reducedMotion ? 16 : durationMs;
    const timer = window.setTimeout(() => {
      setDismissedToken(token);
      onComplete?.();
    }, delay);

    return () => {
      window.clearTimeout(timer);
    };
  }, [active, dismissedToken, token, reducedMotion, durationMs, onComplete]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-transition-kind={kind}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0a0b0f]/95 backdrop-blur-sm transition-opacity"
      style={{ transitionDuration: reducedMotion ? '1ms' : '320ms' }}
    >
      <div className="flex flex-col items-center gap-3 px-6 text-center">
        <span className="font-mono-code text-xs uppercase tracking-[0.28em] text-[#b89b65]">
          {kind === 'doorway' ? 'Location Transition' : kind === 'focus' ? 'Focusing' : 'Scene'}
        </span>
        <p className="font-display text-xl tracking-wider text-[#e9e3d8]">{label}</p>
        {onSkip && (
          <button
            type="button"
            onClick={() => {
              setDismissedToken(token);
              onSkip();
              onComplete?.();
            }}
            className="mt-2 rounded border border-[#b89b65]/50 px-3 py-1 text-xs uppercase tracking-widest text-[#d7be91] hover:bg-[#b89b65]/15"
          >
            Skip Transition
          </button>
        )}
      </div>
    </div>
  );
}
