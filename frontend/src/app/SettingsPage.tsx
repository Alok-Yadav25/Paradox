import { ApiDiagnostics } from '../components/ApiDiagnostics';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Cpu, RefreshCw, RotateCcw, Sparkles, Trash2, Volume2 } from 'lucide-react';
import { AccessibilityBar } from '../components/AccessibilityBar';
import { GameTopNav } from '../components/GameTopNav';
import { SaveSlotModal } from '../components/SaveSlotModal';
import { wipeAllLocalSaves } from '../persistence/db';
import { apiClient } from '../services/apiClient';
import { useGameStore } from '../stores/useGameStore';
import { useProfileStore } from '../stores/useProfileStore';
import { useSettingsStore, type AudioChannel } from '../stores/useSettingsStore';

const AUDIO_CHANNELS: Array<{ key: AudioChannel; label: string; hint: string }> = [
  { key: 'master', label: 'Master Volume', hint: 'Global output bus multiplier' },
  { key: 'music', label: 'Adaptive Score', hint: 'Dynamic noir stems & transitions' },
  { key: 'sfx', label: 'Sound Effects', hint: 'UI ticks, footsteps, stingers & spatial cues' },
  { key: 'environment', label: 'Environment Ambience', hint: 'Window rain & fluorescent lamp bed' },
  { key: 'voices', label: 'Voice Synthesis', hint: 'Optional browser speech synthesis level' },
];

export function SettingsPage() {
  const volumes = useSettingsStore((s) => s.volumes);
  const voiceSynthesisEnabled = useSettingsStore((s) => s.voiceSynthesisEnabled);
  const aiEnhancementEnabled = useSettingsStore((s) => s.aiEnhancementEnabled);
  const setVolume = useSettingsStore((s) => s.setVolume);
  const setVoiceSynthesisEnabled = useSettingsStore((s) => s.setVoiceSynthesisEnabled);
  const setAiEnhancementEnabled = useSettingsStore((s) => s.setAiEnhancementEnabled);
  const resetSettings = useSettingsStore((s) => s.resetSettings);

  const resetProfile = useProfileStore((s) => s.resetProfile);
  const resetGame = useGameStore((s) => s.resetGame);

  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wipeError, setWipeError] = useState<string | null>(null);
  const [wipeDoneMessage, setWipeDoneMessage] = useState<string | null>(null);

  const healthQuery = useQuery({
    queryKey: ['backend-health'],
    queryFn: () => apiClient.checkHealth(),
    enabled: aiEnhancementEnabled,
    staleTime: 15_000,
    retry: false,
  });

  const capabilitiesQuery = useQuery({
    queryKey: ['backend-capabilities'],
    queryFn: () => apiClient.getCapabilities(),
    enabled: aiEnhancementEnabled,
    staleTime: 15_000,
    retry: false,
  });

  const backendOnline = healthQuery.data?.online ?? false;
  const capabilities = capabilitiesQuery.data;

  const handleRefreshDiagnostics = () => {
    void healthQuery.refetch();
    void capabilitiesQuery.refetch();
  };

  const handleWipeAll = async () => {
    setWipeError(null);
    setWipeDoneMessage(null);
    try {
      await wipeAllLocalSaves();
      resetGame();
      resetProfile();
      resetSettings();
      setConfirmWipe(false);
      setWipeDoneMessage(
        'All local save slots, completions, profile data, and settings were cleared.',
      );
    } catch (error) {
      setWipeError(
        error instanceof Error
          ? `Local data could not be cleared: ${error.message}`
          : 'Local data could not be cleared. Please try again.',
      );
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <GameTopNav
        title="Bureau Settings & Accessibility"
        subtitle="Atmosphere themes, 3D quality, channel mixing, accessibility, AI resilience, and local storage"
        backendOnline={backendOnline}
        aiAvailable={capabilities?.aiAvailable}
      />

      <main id="main-content" className="max-w-7xl w-full mx-auto px-6 py-8 flex flex-col gap-8">
        {/* Visuals, Themes & Accessibility */}
        <section className="noir-panel-brass p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <p className="font-mono-code text-xs uppercase tracking-[0.2em] text-[var(--accent-primary)]">
                Visual & Sensory Controls
              </p>
              <h2 className="font-display text-xl">Atmosphere, Graphics & Accessibility</h2>
            </div>
            <button
              type="button"
              onClick={resetSettings}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-[var(--accent-primary)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset Defaults
            </button>
          </div>

          <AccessibilityBar />
        </section>

        {/* Independent Audio Channels & Speech */}
        <section className="noir-panel p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center gap-2">
              <Volume2 className="w-5 h-5 text-[var(--accent-primary)]" aria-hidden="true" />
              <h2 className="font-display text-xl">Audio Mixing & Speech Synthesis</h2>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={voiceSynthesisEnabled}
              onClick={() => setVoiceSynthesisEnabled(!voiceSynthesisEnabled)}
              className="flex items-center gap-3 px-3.5 py-2 border text-xs cursor-pointer"
              style={{
                borderColor: voiceSynthesisEnabled
                  ? 'var(--accent-highlight)'
                  : 'var(--border-subtle)',
                backgroundColor: voiceSynthesisEnabled
                  ? 'rgba(184,155,101,0.14)'
                  : 'var(--bg-secondary)',
              }}
            >
              <span>Browser Speech Synthesis</span>
              <span className="font-mono-code text-[10px] uppercase tracking-widest text-[var(--accent-highlight)]">
                {voiceSynthesisEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {AUDIO_CHANNELS.map((ch) => (
              <div
                key={ch.key}
                className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <label htmlFor={`volume-${ch.key}`} className="text-xs font-semibold">
                    {ch.label}
                  </label>
                  <span className="font-mono-code text-xs text-[var(--accent-highlight)]">
                    {Math.round(volumes[ch.key] * 100)}%
                  </span>
                </div>
                <input
                  id={`volume-${ch.key}`}
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volumes[ch.key]}
                  onChange={(e) => setVolume(ch.key, Number(e.target.value))}
                  className="accent-[var(--accent-primary)] cursor-pointer"
                />
                <p className="text-[11px] text-[var(--text-secondary)]">{ch.hint}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Optional AI Enhancement & Backend Resilience Status */}
        <section className="noir-panel p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-[var(--accent-info)]" aria-hidden="true" />
              <div>
                <h2 className="font-display text-xl">Optional AI Dialogue & Backend Status</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  PARADOX always runs 100% deterministically offline. When FastAPI + Groq are
                  configured, AI enhances phrasing inside strict fact-allowlist guardrails.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRefreshDiagnostics}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-[var(--accent-info)] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Check Backend
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            <button
              type="button"
              role="switch"
              aria-checked={aiEnhancementEnabled}
              onClick={() => setAiEnhancementEnabled(!aiEnhancementEnabled)}
              className="p-4 border text-left flex flex-col justify-between gap-2 cursor-pointer"
              style={{
                borderColor: aiEnhancementEnabled ? 'var(--accent-info)' : 'var(--border-subtle)',
                backgroundColor: aiEnhancementEnabled
                  ? 'rgba(82,125,135,0.16)'
                  : 'var(--bg-secondary)',
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[var(--accent-info)]" aria-hidden="true" />
                  AI Enhancement Toggle
                </span>
                <span className="font-mono-code text-xs text-[var(--accent-highlight)]">
                  {aiEnhancementEnabled ? 'ENABLED' : 'OFFLINE ONLY'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Switches interrogation phrasing to the FastAPI Groq endpoint when online; falls back
                instantaneously if offline or rate-limited.
              </p>
            </button>

            <div className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col justify-center gap-1">
              <p className="font-mono-code text-[10px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
                FastAPI Service Status
              </p>
              <p
                className="text-sm font-semibold"
                style={{
                  color: backendOnline ? 'var(--accent-info)' : 'var(--accent-highlight)',
                }}
              >
                {backendOnline
                  ? `Connected (v${healthQuery.data?.version ?? '1.0'})`
                  : 'Offline — Local Deterministic Mode Active'}
              </p>
            </div>

            <div className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col justify-center gap-1">
              <p className="font-mono-code text-[10px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
                Active Inference Provider
              </p>
              <p className="text-sm font-semibold">
                {capabilities?.aiAvailable
                  ? `Groq (${capabilities.activeModel ?? 'active'})`
                  : 'Rule-Based Deterministic Engine'}
              </p>
              {typeof capabilities?.remainingSessionQuota === 'number' && (
                <p className="font-mono-code text-[11px] text-[var(--text-secondary)]">
                  Remaining Session Quota: {capabilities.remainingSessionQuota}
                </p>
              )}
            </div>
          </div>
        </section>

        <section aria-label="AI connection check" className="noir-panel p-6">
          <h2 className="font-display text-xl mb-3">Check AI Connection</h2>
          <ApiDiagnostics />
        </section>

        {/* Save Data Export / Import / Wipe */}
        <section className="noir-panel p-6 flex flex-col gap-6">
          <SaveSlotModal open embedded onClose={() => {}} />

          <div className="border-t border-[var(--border-subtle)] pt-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-mono-code text-xs uppercase tracking-[0.18em] text-[var(--accent-danger)] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                Irreversible Local Data Wipe
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Removes all IndexedDB save slots, completions, daily records, custom packs, and
                preferences from this browser.
              </p>
              {wipeError && (
                <p role="alert" className="text-xs text-[#ffb3bc] mt-2">
                  {wipeError}
                </p>
              )}
              {wipeDoneMessage && (
                <p role="status" className="text-xs text-[var(--accent-highlight)] mt-2">
                  {wipeDoneMessage}
                </p>
              )}
            </div>

            {!confirmWipe ? (
              <button
                type="button"
                onClick={() => setConfirmWipe(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs uppercase tracking-[0.16em] border border-[var(--accent-danger)] text-[#ffb3bc] hover:bg-[rgba(143,48,59,0.25)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Wipe All Save Data
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleWipeAll()}
                  className="px-4 py-2 text-xs uppercase tracking-[0.16em] bg-[var(--accent-danger)] text-white font-semibold cursor-pointer"
                >
                  Confirm Permanent Wipe
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmWipe(false)}
                  className="px-3 py-2 text-xs border border-[var(--border-subtle)] text-[var(--text-secondary)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
