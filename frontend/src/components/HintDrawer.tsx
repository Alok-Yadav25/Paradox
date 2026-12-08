import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { HelpCircle, Lock, Sparkles, X } from 'lucide-react';

export interface ProgressiveHintDisplay {
  tier: 1 | 2 | 3 | 4 | 5;
  title: string;
  hintText: string;
  category?: string;
}

export interface HintDrawerProps {
  open: boolean;
  onClose: () => void;
  unlockedTier: number;
  hints: ProgressiveHintDisplay[];
  onUnlockNextTier: () => void;
  hintsUsed: number;
  maxHints: number | null;
}

const TIER_TITLES: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'Tier I · General Direction',
  2: 'Tier II · Person or Location Lead',
  3: 'Tier III · Evidence Category Focus',
  4: 'Tier IV · Missing Graph Connection',
  5: 'Tier V · Strong Deduction Assistance',
};

/**
 * 5-tier Progressive Hint Drawer (Section 26).
 */
export function HintDrawer({
  open,
  onClose,
  unlockedTier,
  hints,
  onUnlockNextTier,
  hintsUsed,
  maxHints,
}: HintDrawerProps) {
  const dialogRef = useDialogAccessibility(open, onClose);

  if (!open) return null;

  const limitReached = maxHints !== null && hintsUsed >= maxHints;
  const allUnlocked = unlockedTier >= 5;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Progressive Investigation Hints"
      className="fixed inset-y-0 right-0 z-50 max-w-md w-full bg-[#0d0f15]/96 border-l border-[var(--border-strong)] backdrop-blur-lg p-6 flex flex-col gap-5 overflow-y-auto shadow-[0_0_48px_rgba(0,0,0,0.85)]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <p className="font-mono-code text-[11px] uppercase tracking-[0.2em] text-[var(--accent-primary)]">
            KnowledgeGraph Deduction Assist
          </p>
          <h2 className="font-display text-xl mt-0.5 flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[var(--accent-highlight)]" aria-hidden="true" />
            Progressive Hints
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close hints drawer"
          className="p-1.5 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-highlight)] cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
        Hints are computed strictly from the verified case KnowledgeGraph and your currently
        discovered clues—never spoiling unearned solution paths unless you escalate to Tier V.
      </p>

      {maxHints !== null && (
        <div className="px-3 py-2 border border-[var(--border-strong)] bg-[var(--bg-secondary)] font-mono-code text-xs text-[var(--accent-highlight)]">
          Timed Mode Budget: {hintsUsed} / {maxHints} hint escalations used
        </div>
      )}

      <div className="flex flex-col gap-3 flex-1">
        {([1, 2, 3, 4, 5] as const).map((tier) => {
          const isUnlocked = tier <= unlockedTier;
          const entry = hints.find((h) => h.tier === tier);
          return (
            <div
              key={tier}
              className="p-3.5 border transition-colors"
              style={{
                borderColor: isUnlocked ? 'var(--border-strong)' : 'var(--border-subtle)',
                backgroundColor: isUnlocked ? 'var(--bg-panel)' : 'var(--bg-secondary)',
                opacity: isUnlocked ? 1 : 0.65,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-code text-[11px] uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                  {entry?.title ?? TIER_TITLES[tier]}
                </span>
                {!isUnlocked && (
                  <Lock className="w-3.5 h-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                )}
              </div>
              {isUnlocked && entry ? (
                <p className="text-sm text-[var(--text-primary)] mt-2 leading-relaxed">
                  {entry.hintText}
                </p>
              ) : (
                <p className="text-xs text-[var(--text-secondary)] italic mt-1.5">
                  Locked. Escalate hint tier if you remain deadlocked.
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={limitReached || allUnlocked}
          onClick={onUnlockNextTier}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs uppercase tracking-[0.18em] font-semibold bg-[var(--accent-primary)] text-[#0a0b0f] hover:bg-[var(--accent-highlight)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          {allUnlocked
            ? 'All 5 Hint Tiers Revealed'
            : limitReached
              ? 'Timed Hint Cap Reached'
              : `Reveal Tier ${unlockedTier + 1} Hint`}
        </button>
      </div>
    </div>
  );
}
