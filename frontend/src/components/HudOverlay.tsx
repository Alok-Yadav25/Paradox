import { useState } from 'react';
import {
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Eye,
  FileSearch,
  FlaskConical,
  Gavel,
  GitBranch,
  HelpCircle,
  Lock,
  MapPin,
  MessageSquare,
  Pause,
  Save,
  Sparkles,
} from 'lucide-react';
import type { GroundTruth } from '../game/core/types';
import { audioEngine } from '../audio';
import { useGameStore } from '../stores/useGameStore';

export type InvestigationTab =
  'explore' | 'interrogate' | 'board' | 'timeline' | 'forensics' | 'journal' | 'accuse';

export interface HudOverlayProps {
  caseDef: GroundTruth;
  activeTab: InvestigationTab;
  onSelectTab: (tab: InvestigationTab) => void;
  onNavigateLocation?: (locationId: string) => void;
  timedMode: boolean;
  remainingSeconds: number | null;
  observationAssist: boolean;
  onToggleObservationAssist: () => void;
  photoMode: boolean;
  onTogglePhotoMode: () => void;
  onCapturePhoto?: () => void;
  onOpenHints: () => void;
  onOpenPause: () => void;
  onOpenSaves: () => void;
  aiEnhancedActive: boolean;
  backendOnline: boolean;
  hintsUsed: number;
  maxHints: number | null;
  autoSaveStatus?: string | null;
}

const DOCK_ITEMS: Array<{
  id: InvestigationTab;
  label: string;
  shortcut: string;
  icon: typeof Compass;
}> = [
  { id: 'explore', label: 'Explore', shortcut: '1', icon: Compass },
  { id: 'interrogate', label: 'Interrogate', shortcut: '2', icon: MessageSquare },
  { id: 'board', label: 'Evidence Board', shortcut: '3', icon: GitBranch },
  { id: 'timeline', label: 'Timeline', shortcut: '4', icon: Clock },
  { id: 'forensics', label: 'Forensic Lab', shortcut: '5', icon: FlaskConical },
  { id: 'journal', label: 'Journal', shortcut: '6', icon: BookOpen },
  { id: 'accuse', label: 'Accuse', shortcut: '7', icon: Gavel },
];

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Minimal, non-obstructive gameplay HUD per Section 22.
 */
export function HudOverlay({
  caseDef,
  activeTab,
  onSelectTab,
  onNavigateLocation,
  timedMode,
  remainingSeconds,
  observationAssist,
  onToggleObservationAssist,
  photoMode,
  onTogglePhotoMode,
  onCapturePhoto,
  onOpenHints,
  onOpenPause,
  onOpenSaves,
  aiEnhancedActive,
  backendOnline,
  hintsUsed,
  maxHints,
  autoSaveStatus,
}: HudOverlayProps) {
  const currentLocationId = useGameStore((s) => s.currentLocationId);
  const unlockedLocationIds = useGameStore((s) => s.unlockedLocationIds);
  const discoveredEvidenceIds = useGameStore((s) => s.discoveredEvidenceIds);
  const solvedForensicIds = useGameStore((s) => s.solvedForensicIds);
  const unlockedDeductionIds = useGameStore((s) => s.unlockedDeductionIds);
  const moveToLocation = useGameStore((s) => s.moveToLocation);

  const [objectivesOpen, setObjectivesOpen] = useState(false);

  const totalForensicCount = caseDef.evidence.filter((e) => e.forensicPuzzleType !== 'none').length;
  const currentLocation = caseDef.locations.find((l) => l.id === currentLocationId);

  if (photoMode) {
    return (
      <div className="fixed bottom-6 right-6 z-30 flex items-center gap-2 bg-[#0a0b0f]/90 border border-[var(--border-strong)] px-4 py-2.5 backdrop-blur-md">
        <span className="font-mono-code text-xs uppercase tracking-[0.16em] text-[var(--accent-highlight)]">
          Photo Mode
        </span>
        {onCapturePhoto && (
          <button
            type="button"
            onClick={onCapturePhoto}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs bg-[var(--accent-primary)] text-[#0a0b0f] font-medium cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            Capture Frame
          </button>
        )}
        <button
          type="button"
          onClick={onTogglePhotoMode}
          className="px-3 py-1 text-xs border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-highlight)] cursor-pointer"
        >
          Exit Photo Mode
        </button>
      </div>
    );
  }

  const urgentTimer = timedMode && remainingSeconds !== null && remainingSeconds <= 120;

  return (
    <>
      {/* Top Minimal HUD Strip */}
      <header className="hud-header sticky top-0 z-30 pointer-events-none px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-start justify-between gap-3">
          {/* Left: Case Identity + Collapsed Objectives */}
          <div className="pointer-events-auto flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2.5 bg-[#0a0b0f]/86 border border-[var(--border-subtle)] backdrop-blur-md px-3.5 py-2">
              <div>
                <p className="font-mono-code text-[10px] uppercase tracking-[0.18em] text-[var(--accent-primary)]">
                  CH.{caseDef.chapter} · {caseDef.mode.toUpperCase()}
                  {currentLocation ? ` · ${currentLocation.name}` : ''}
                </p>
                <p className="font-display text-sm font-semibold tracking-wide text-[var(--text-primary)]">
                  {caseDef.title}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setObjectivesOpen((v) => !v)}
                aria-expanded={objectivesOpen}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono-code border border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--accent-highlight)] cursor-pointer"
              >
                <FileSearch
                  className="w-3.5 h-3.5 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <span>
                  {discoveredEvidenceIds.length}/{caseDef.evidence.length} Clues
                </span>
                {objectivesOpen ? (
                  <ChevronUp className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3 h-3" aria-hidden="true" />
                )}
              </button>

              {timedMode && remainingSeconds !== null && (
                <div
                  data-testid="timed-mode-countdown"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 font-mono-code text-xs border"
                  style={{
                    borderColor: urgentTimer ? 'var(--accent-danger)' : 'var(--border-strong)',
                    backgroundColor: urgentTimer ? 'rgba(143,48,59,0.22)' : 'rgba(16,18,24,0.9)',
                    color: urgentTimer ? '#ff9ba6' : 'var(--accent-highlight)',
                  }}
                >
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{formatCountdown(remainingSeconds)}</span>
                </div>
              )}
            </div>

            {objectivesOpen && (
              <div className="noir-panel p-3.5 max-w-sm text-xs flex flex-col gap-2">
                <p className="font-mono-code text-[10px] uppercase tracking-[0.18em] text-[var(--accent-primary)]">
                  Active Investigation Ledger
                </p>
                <ul className="space-y-1 text-[var(--text-secondary)]">
                  <li>
                    • Collect evidence ({discoveredEvidenceIds.length}/{caseDef.evidence.length}{' '}
                    discovered)
                  </li>
                  <li>
                    • Resolve forensic analysis ({solvedForensicIds.length}/{totalForensicCount}{' '}
                    completed)
                  </li>
                  <li>
                    • Synthesize decisive deductions ({unlockedDeductionIds.length}/
                    {caseDef.decisiveDeductions.length} unlocked)
                  </li>
                  <li>• Identify culprit, motive, and opportunity in Accuse Workbench</li>
                </ul>
                {autoSaveStatus && (
                  <p className="font-mono-code text-[10px] text-[var(--accent-info)] border-t border-[var(--border-subtle)] pt-1.5">
                    {autoSaveStatus}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Right: Controls */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 bg-[#0a0b0f]/86 border border-[var(--border-subtle)] backdrop-blur-md px-2.5 py-1.5">
            <span
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 font-mono-code text-[10px] uppercase tracking-[0.14em] border border-[var(--border-subtle)] text-[var(--accent-info)]"
              title={
                aiEnhancedActive
                  ? 'Groq AI dialogue narrative enhancement active'
                  : 'Deterministic local rule-based engine active'
              }
            >
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              {aiEnhancedActive && backendOnline ? 'AI ENHANCED' : 'OFFLINE ENGINE'}
            </span>

            <button
              type="button"
              onClick={onToggleObservationAssist}
              aria-label="Observe"
              aria-pressed={observationAssist}
              title="Toggle Observation Assist hotspot highlights (O)"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border cursor-pointer transition-colors"
              style={{
                borderColor: observationAssist ? 'var(--accent-highlight)' : 'var(--border-subtle)',
                backgroundColor: observationAssist ? 'rgba(184,155,101,0.16)' : 'transparent',
                color: observationAssist ? 'var(--accent-highlight)' : 'var(--text-secondary)',
              }}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Observe</span>
            </button>

            <button
              type="button"
              onClick={onTogglePhotoMode}
              aria-label="Photo"
              title="Toggle Photo Mode (P)"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-highlight)] cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Photo</span>
            </button>

            <button
              type="button"
              onClick={onOpenHints}
              title="Progressive Hints (H)"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-highlight)] cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>
                Hint
                {maxHints !== null ? ` (${hintsUsed}/${maxHints})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenSaves}
              aria-label="Save"
              title="Save Slots"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-highlight)] cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Save</span>
            </button>

            <button
              type="button"
              onClick={onOpenPause}
              aria-label="Pause investigation"
              title="Pause & Settings (Esc)"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border-strong)] text-[var(--accent-highlight)] hover:bg-[var(--accent-primary)] hover:text-[#0a0b0f] cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Menu</span>
            </button>
          </div>
        </div>
      </header>

      {/* Location Switcher Pill Strip (visible in Explore mode) */}
      {activeTab === 'explore' && caseDef.locations.length > 0 && (
        <nav
          aria-label="Scene locations"
          className="hud-locations fixed left-1/2 -translate-x-1/2 z-20 max-w-4xl w-[calc(100%-2rem)] flex justify-center pointer-events-none"
        >
          <div className="hud-location-items pointer-events-auto flex items-center gap-1.5 bg-[#0a0b0f]/96 border border-[var(--border-subtle)] backdrop-blur-md px-3 py-1.5">
            <span className="font-mono-code text-[10px] uppercase tracking-[0.16em] text-[var(--text-secondary)] mr-1">
              Locations:
            </span>
            {caseDef.locations.map((loc) => {
              const unlocked = unlockedLocationIds.includes(loc.id);
              const active = currentLocationId === loc.id;
              return (
                <button
                  key={loc.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => {
                    if (onNavigateLocation) {
                      onNavigateLocation(loc.id);
                    } else if (moveToLocation(loc.id)) {
                      audioEngine.playSfx('footstep_wood');
                    }
                  }}
                  title={
                    unlocked
                      ? loc.description
                      : 'Locked: discover linked key evidence or facts to unlock access'
                  }
                  className="inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1 text-xs border transition-colors"
                  style={{
                    borderColor: active
                      ? 'var(--accent-highlight)'
                      : unlocked
                        ? 'var(--border-subtle)'
                        : 'rgba(37,44,54,0.55)',
                    backgroundColor: active ? 'rgba(184,155,101,0.18)' : 'transparent',
                    color: active
                      ? 'var(--accent-highlight)'
                      : unlocked
                        ? 'var(--text-primary)'
                        : 'var(--text-secondary)',
                    opacity: unlocked ? 1 : 0.55,
                    cursor: unlocked ? 'pointer' : 'not-allowed',
                  }}
                >
                  {unlocked ? (
                    <MapPin className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <Lock className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span>{loc.name}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Bottom Contextual Dock */}
      <nav
        aria-label="Investigation tools dock"
        className="hud-dock fixed bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-4xl w-[calc(100%-1.5rem)] flex justify-center pointer-events-none"
      >
        <div
          role="tablist"
          aria-label="Investigation modes"
          className="hud-dock-items pointer-events-auto flex items-center gap-1 overflow-x-auto bg-[#0a0b0f]/92 border border-[var(--border-strong)] backdrop-blur-md px-2 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.75)]"
        >
          {DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`hud-dock-${item.id}`}
                onMouseEnter={() => audioEngine.playSfx('ui_hover', { suppressSubtitle: true })}
                onClick={() => {
                  audioEngine.playSfx('ui_select', { suppressSubtitle: true });
                  onSelectTab(item.id);
                }}
                className="hud-tool inline-flex items-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap border transition-colors cursor-pointer"
                style={{
                  borderColor: active ? 'var(--accent-primary)' : 'transparent',
                  backgroundColor: active ? 'rgba(184,155,101,0.18)' : 'transparent',
                  color: active ? 'var(--accent-highlight)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="font-medium hidden sm:inline">{item.label}</span>
                <span className="sm:hidden">
                  {item.id === 'board'
                    ? 'Board'
                    : item.id === 'forensics'
                      ? 'Lab'
                      : item.id === 'interrogate'
                        ? 'Interview'
                        : item.label}
                </span>
                <span className="hidden lg:inline font-mono-code text-[10px] opacity-60">
                  {item.shortcut}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
