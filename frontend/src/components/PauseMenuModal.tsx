import { HelpGuide } from './HelpGuide';
import type { InvestigationTab } from './HudOverlay';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { useState } from 'react';
import { FolderOpen, Home, Play, Save, Sparkles, Volume2, X } from 'lucide-react';
import type { SaveGameFile } from '../game/core/types';
import { useSettingsStore } from '../stores/useSettingsStore';
import { AccessibilityBar } from './AccessibilityBar';
import { SaveSlotModal } from './SaveSlotModal';

export interface PauseMenuModalProps {
  open: boolean;
  onClose: () => void;
  aiEnhancedActive: boolean;
  backendOnline: boolean;
  onLoadSave: (save: SaveGameFile) => Promise<void> | void;
  onReturnToArchive: () => void;
  onReturnToMenu: () => void;
  onSelectTool?: (tool: InvestigationTab) => void;
}

/**
 * Pause overlay providing resume, save/load/export/import, quick quality/audio/theme controls,
 * AI mode indicator, and safe exit routes.
 */
export function PauseMenuModal({
  open,
  onClose,
  aiEnhancedActive,
  backendOnline,
  onLoadSave,
  onReturnToArchive,
  onReturnToMenu,
  onSelectTool,
}: PauseMenuModalProps) {
  const [activeSection, setActiveSection] = useState<'overview' | 'saves' | 'display' | 'help'>(
    'overview',
  );
  const volumes = useSettingsStore((s) => s.volumes);
  const setVolume = useSettingsStore((s) => s.setVolume);
  const aiEnhancementEnabled = useSettingsStore((s) => s.aiEnhancementEnabled);
  const setAiEnhancementEnabled = useSettingsStore((s) => s.setAiEnhancementEnabled);

  const dialogRef = useDialogAccessibility(open, onClose);

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Investigation Paused"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/82 backdrop-blur-md"
    >
      <div className="noir-panel-brass max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 flex flex-col gap-6 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Resume investigation"
          className="absolute top-5 right-5 p-1.5 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-highlight)] cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="border-b border-[var(--border-subtle)] pb-4 flex flex-wrap items-center justify-between gap-4 pr-10">
          <div>
            <p className="font-mono-code text-xs uppercase tracking-[0.22em] text-[var(--accent-primary)]">
              Bureau Pause Protocol
            </p>
            <h2 className="font-display text-2xl mt-0.5">Investigation Suspended</h2>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] font-mono-code text-xs">
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-info)]" aria-hidden="true" />
            <span>
              {aiEnhancedActive && backendOnline
                ? 'AI Mode: Groq Enhanced'
                : 'AI Mode: Offline Deterministic'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'overview', label: 'Resume & Audio' },
            { id: 'saves', label: 'Save / Load / JSON' },
            { id: 'display', label: 'Theme & Accessibility' },
            { id: 'help', label: 'How to Play & Help' },
          ].map((tab) => {
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setActiveSection(tab.id as 'overview' | 'saves' | 'display' | 'help')
                }
                className="px-3.5 py-1.5 text-xs uppercase tracking-[0.16em] border cursor-pointer"
                style={{
                  borderColor: active ? 'var(--accent-highlight)' : 'var(--border-subtle)',
                  backgroundColor: active ? 'rgba(184,155,101,0.16)' : 'var(--bg-secondary)',
                  color: active ? 'var(--accent-highlight)' : 'var(--text-secondary)',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeSection === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 text-xs uppercase tracking-[0.2em] font-semibold bg-[var(--accent-primary)] text-[#0a0b0f] hover:bg-[var(--accent-highlight)] cursor-pointer"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                Resume Investigation
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('saves')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs uppercase tracking-[0.18em] border border-[var(--border-strong)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--accent-highlight)] cursor-pointer"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                Manage Save Slots & JSON
              </button>
              <button
                type="button"
                onClick={onReturnToArchive}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs uppercase tracking-[0.18em] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" aria-hidden="true" />
                Switch Case (Archive)
              </button>
              <button
                type="button"
                onClick={onReturnToMenu}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs uppercase tracking-[0.18em] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--accent-danger)] cursor-pointer"
              >
                <Home className="w-4 h-4" aria-hidden="true" />
                Return to Main Menu
              </button>
            </div>

            <div className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col gap-4">
              <div className="flex items-center gap-2 text-xs font-mono-code uppercase tracking-[0.18em] text-[var(--accent-primary)]">
                <Volume2 className="w-4 h-4" aria-hidden="true" />
                Quick Mix & AI Toggle
              </div>

              {(
                [
                  { key: 'master', label: 'Master' },
                  { key: 'music', label: 'Music' },
                  { key: 'sfx', label: 'Sound Effects' },
                  { key: 'environment', label: 'Environment' },
                ] as const
              ).map((ch) => (
                <label key={ch.key} className="flex flex-col gap-1 text-xs">
                  <div className="flex justify-between">
                    <span>{ch.label}</span>
                    <span className="font-mono-code text-[var(--accent-highlight)]">
                      {Math.round(volumes[ch.key] * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volumes[ch.key]}
                    onChange={(e) => setVolume(ch.key, Number(e.target.value))}
                    className="accent-[var(--accent-primary)] cursor-pointer"
                  />
                </label>
              ))}

              <button
                type="button"
                role="switch"
                aria-checked={aiEnhancementEnabled}
                onClick={() => setAiEnhancementEnabled(!aiEnhancementEnabled)}
                className="mt-1 flex items-center justify-between px-3 py-2 border text-xs cursor-pointer"
                style={{
                  borderColor: aiEnhancementEnabled ? 'var(--accent-info)' : 'var(--border-subtle)',
                  backgroundColor: aiEnhancementEnabled ? 'rgba(82,125,135,0.16)' : 'transparent',
                }}
              >
                <span>Optional AI Dialogue Enhancement</span>
                <span className="font-mono-code text-[10px] uppercase tracking-widest">
                  {aiEnhancementEnabled ? 'ENABLED' : 'OFF'}
                </span>
              </button>
            </div>
          </div>
        )}

        {activeSection === 'saves' && (
          <SaveSlotModal
            open
            embedded
            canSaveCurrent
            onClose={onClose}
            onLoadSave={async (save) => {
              await onLoadSave(save);
              onClose();
            }}
          />
        )}

        {activeSection === 'help' && (
          <HelpGuide
            onSelectTool={
              onSelectTool
                ? (tool) => {
                    onClose();
                    onSelectTool(tool);
                  }
                : undefined
            }
          />
        )}

        {activeSection === 'display' && <AccessibilityBar compact />}
      </div>
    </div>
  );
}
