import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Dices,
  Flame,
  FolderPlus,
  HardDrive,
  Infinity as InfinityIcon,
  Layers,
  Play,
  Sparkles,
} from 'lucide-react';
import { THEME_PRESETS } from '../components/themePresets';
import { GameTopNav } from '../components/GameTopNav';
import { SaveSlotModal } from '../components/SaveSlotModal';
import { getUtcDailySeed } from '../game/core/rng';
import type {
  CaseCompletionRecord,
  DailyRecord,
  DifficultyLevel,
  GroundTruth,
  SaveGameFile,
  ThemePreset,
} from '../game/core/types';
import {
  CAMPAIGN_CHAPTERS,
  COLD_CASES,
  generateCaseAsync,
  generateDailyCase,
} from '../game/generation';
import { resolveCaseFromSave } from '../hooks/resolveCaseFromSave';
import { listCaseCompletions, listDailyRecords } from '../persistence/db';
import { useGameStore } from '../stores/useGameStore';
import { useProfileStore } from '../stores/useProfileStore';
import { useSettingsStore } from '../stores/useSettingsStore';

type ArchiveTab = 'story' | 'infinite' | 'daily' | 'cold' | 'saves' | 'custom';

const DIFFICULTIES: Array<{
  id: DifficultyLevel;
  label: string;
  sublabel: string;
  timedMinutes: number;
}> = [
  {
    id: 'standard',
    label: 'Rookie',
    sublabel: '3–4 suspects · Focused graph & direct contradictions',
    timedMinutes: 12,
  },
  {
    id: 'detective',
    label: 'Investigator',
    sublabel: '5 suspects · Interlocked motives & red herrings',
    timedMinutes: 16,
  },
  {
    id: 'inspector',
    label: 'Master Detective',
    sublabel: '6–7 suspects · Multi-room alibi webs',
    timedMinutes: 20,
  },
  {
    id: 'mastermind',
    label: 'Paradox',
    sublabel: '8 suspects · Dense deception topology & subtle leaks',
    timedMinutes: 25,
  },
];

export function CaseArchivePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const startCase = useGameStore((s) => s.startCase);
  const restoreFromSave = useGameStore((s) => s.restoreFromSave);
  const customCasePacks = useProfileStore((s) => s.customCasePacks);
  const solvedCaseIds = useProfileStore((s) => s.solvedCaseIds);
  const setThemePreset = useSettingsStore((s) => s.setThemePreset);
  const defaultTheme = useSettingsStore((s) => s.themePreset);

  const paramMode = searchParams.get('mode');
  const activeTab: ArchiveTab =
    paramMode === 'infinite' ||
    paramMode === 'daily' ||
    paramMode === 'cold' ||
    paramMode === 'saves' ||
    paramMode === 'custom'
      ? paramMode
      : 'story';

  const [timedMode, setTimedMode] = useState(() => searchParams.get('timed') === '1');
  const [seedInput, setSeedInput] = useState('vesper-1929-chronicle');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('detective');
  const [infiniteTheme, setInfiniteTheme] = useState<ThemePreset>(defaultTheme);
  const [generating, setGenerating] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [copiedSeed, setCopiedSeed] = useState(false);

  const [completions, setCompletions] = useState<CaseCompletionRecord[]>([]);
  const [dailyRecords, setDailyRecords] = useState<DailyRecord[]>([]);

  const utcDaily = getUtcDailySeed();

  useEffect(() => {
    void listCaseCompletions()
      .then((rows) => setCompletions(rows))
      .catch(() => setCompletions([]));
    void listDailyRecords()
      .then((rows) => setDailyRecords(rows))
      .catch(() => setDailyRecords([]));
  }, []);

  const selectTab = (tab: ArchiveTab) => {
    setSearchParams({ mode: tab });
  };

  const launchCase = (caseDef: GroundTruth) => {
    if (caseDef.themePreset) {
      setThemePreset(caseDef.themePreset);
    }
    const diffMeta = DIFFICULTIES.find((d) => d.id === caseDef.difficulty) ?? DIFFICULTIES[1]!;
    const timeSeconds = timedMode ? diffMeta.timedMinutes * 60 : 0;
    startCase(caseDef, timedMode ? timeSeconds : undefined);
    navigate(timedMode ? `/play?timed=1&limit=${timeSeconds}` : '/play');
  };

  const handleGenerateInfinite = async () => {
    setGenerating(true);
    try {
      const cleanSeed = seedInput.trim() || `vesper-${Date.now()}`;
      const result = await generateCaseAsync({
        seed: cleanSeed,
        difficulty,
        mode: 'procedural',
        themePreset: infiniteTheme,
      });
      launchCase(result.caseDef);
    } finally {
      setGenerating(false);
    }
  };

  const handleLaunchDaily = async () => {
    setGenerating(true);
    try {
      const result = await generateCaseAsync({
        seed: utcDaily.seedString,
        mode: 'daily',
        difficulty: 'detective',
        caseIdOverride: `daily_${utcDaily.dateKey.replaceAll('-', '_')}`,
        titleOverride: `Daily Cipher — ${utcDaily.dateKey}`,
        subtitleOverride: `Global deterministic UTC investigation (${utcDaily.dateKey})`,
        themePreset: 'midnight-noir',
      });
      launchCase(result.caseDef);
    } catch {
      launchCase(generateDailyCase());
    } finally {
      setGenerating(false);
    }
  };

  const handleRandomSeed = () => {
    const words = ['vesper', 'cipher', 'clockwork', 'obsidian', 'alibi', 'rain', 'archivist'];
    const pick = words[Math.floor(Math.random() * words.length)]!;
    const num = Math.floor(1000 + Math.random() * 9000);
    setSeedInput(`${pick}-${num}`);
  };

  const handleCopySeed = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(seedInput);
      setCopyError(null);
      setCopiedSeed(true);
      window.setTimeout(() => setCopiedSeed(false), 2000);
    } catch {
      setCopyError('Clipboard unavailable. Select the case seed and copy it manually.');
    }
  };

  const handleLoadSave = async (save: SaveGameFile) => {
    const caseDef = await resolveCaseFromSave(save, customCasePacks);
    restoreFromSave(caseDef, save);
    navigate('/play');
  };

  const todayRecord = dailyRecords.find((d) => d.dateKey === utcDaily.dateKey);

  return (
    <div className="min-h-screen flex flex-col">
      <GameTopNav
        title="Case Archive & Operations Desk"
        subtitle="Campaign Chapters I–VI, Infinite Procedural Seeds, UTC Daily Mystery, Cold Cases, and Timed Trials"
      />

      <main id="main-content" className="max-w-7xl w-full mx-auto px-6 py-8 flex flex-col gap-6">
        {copyError && (
          <p role="status" className="text-sm text-[var(--accent-highlight)]">
            {copyError}
          </p>
        )}
        {/* Mode Tabs + Detective vs The Clock Toggle */}
        <section className="noir-panel-brass p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Case modes">
            {(
              [
                { id: 'story', label: 'Story Campaign (I–VI)', icon: Layers },
                { id: 'infinite', label: 'Infinite Investigation', icon: InfinityIcon },
                { id: 'daily', label: 'Daily Mystery', icon: Calendar },
                { id: 'cold', label: 'Cold Cases', icon: Archive },
                { id: 'saves', label: 'Saved Files', icon: HardDrive },
                { id: 'custom', label: 'Custom Packs', icon: FolderPlus },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectTab(tab.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs uppercase tracking-[0.14em] border cursor-pointer transition-colors"
                  style={{
                    borderColor: active ? 'var(--accent-highlight)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'rgba(184,155,101,0.16)' : 'var(--bg-secondary)',
                    color: active ? 'var(--accent-highlight)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Optional Timed Investigation Toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={timedMode}
            data-testid="timed-mode-toggle"
            onClick={() => setTimedMode((v) => !v)}
            className="inline-flex items-center gap-2.5 px-3.5 py-2 text-xs border cursor-pointer transition-colors"
            style={{
              borderColor: timedMode ? 'var(--accent-danger)' : 'var(--border-subtle)',
              backgroundColor: timedMode ? 'rgba(143,48,59,0.22)' : 'var(--bg-secondary)',
              color: timedMode ? '#ffb8c0' : 'var(--text-primary)',
            }}
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Detective vs The Clock</span>
            <span className="font-mono-code text-[10px] uppercase tracking-widest">
              {timedMode ? 'TIMED (3 HINTS MAX)' : 'UNTIMED STANDARD'}
            </span>
          </button>
        </section>

        {/* Story Campaign Chapters I-VI */}
        {activeTab === 'story' && (
          <section
            aria-label="Story campaign chapters"
            className="grid grid-cols-1 md:grid-cols-2 gap-5"
          >
            {CAMPAIGN_CHAPTERS.map((chapterCase) => {
              const solved = solvedCaseIds.includes(chapterCase.caseId);
              const bestCompletion = completions.find((c) => c.caseId === chapterCase.caseId);
              const diffLabel =
                DIFFICULTIES.find((d) => d.id === chapterCase.difficulty)?.label ??
                chapterCase.difficulty;

              return (
                <article
                  key={chapterCase.caseId}
                  className="noir-panel p-6 flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-code text-[11px] uppercase tracking-[0.2em] text-[var(--accent-primary)]">
                        Chapter {chapterCase.chapter} · {diffLabel}
                      </span>
                      {solved && (
                        <span className="inline-flex items-center gap-1 font-mono-code text-[10px] px-2 py-0.5 border border-[var(--accent-primary)] text-[var(--accent-highlight)]">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          CLOSED {bestCompletion ? `· GRADE ${bestCompletion.grade}` : ''}
                        </span>
                      )}
                    </div>

                    <h2 className="font-display text-xl">{chapterCase.title}</h2>
                    {chapterCase.subtitle && (
                      <p className="font-editorial italic text-base text-[var(--accent-highlight)]">
                        {chapterCase.subtitle}
                      </p>
                    )}
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed mt-1">
                      {chapterCase.synopsis}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)]">
                    <span className="font-mono-code text-[11px] text-[var(--text-secondary)]">
                      {chapterCase.characters.length} Suspects · {chapterCase.evidence.length}{' '}
                      Evidence · {chapterCase.locations.length} Locations
                    </span>
                    <button
                      type="button"
                      data-testid={`launch-chapter-${chapterCase.chapter}`}
                      onClick={() => launchCase(chapterCase)}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs uppercase tracking-[0.18em] font-semibold bg-[var(--accent-primary)] text-[#0a0b0f] hover:bg-[var(--accent-highlight)] cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      Investigate
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* Infinite Procedural Investigation */}
        {activeTab === 'infinite' && (
          <section className="noir-panel p-6 sm:p-8 flex flex-col gap-6">
            <div>
              <p className="font-mono-code text-xs uppercase tracking-[0.2em] text-[var(--accent-primary)]">
                Deterministic Procedural Solver Pipeline
              </p>
              <h2 className="font-display text-2xl mt-1">Infinite Investigation Generator</h2>
              <p className="text-xs text-[var(--text-secondary)] max-w-2xl mt-1">
                Share any seed string with another detective to investigate the exact same crime
                graph. Every generated mystery is verified by the automated solver prior to launch.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col gap-4">
                <div>
                  <label
                    htmlFor="infinite-seed-input"
                    className="font-mono-code text-xs uppercase tracking-[0.16em] text-[var(--accent-primary)] block mb-1.5"
                  >
                    Shareable Case Seed
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="infinite-seed-input"
                      type="text"
                      value={seedInput}
                      onChange={(e) => setSeedInput(e.target.value)}
                      className="flex-1 px-3 py-2 text-sm font-mono-code bg-[var(--bg-primary)] border border-[var(--border-subtle)]"
                    />
                    <button
                      type="button"
                      onClick={handleRandomSeed}
                      title="Randomize seed"
                      className="px-3 py-2 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-[var(--accent-primary)] cursor-pointer"
                    >
                      <Dices className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopySeed()}
                      title="Copy seed"
                      className="px-3 py-2 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-[var(--accent-primary)] cursor-pointer text-xs"
                    >
                      <Copy className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  {copiedSeed && (
                    <p className="font-mono-code text-[11px] text-[var(--accent-info)] mt-1">
                      Seed copied to clipboard.
                    </p>
                  )}
                </div>

                <div>
                  <p className="font-mono-code text-xs uppercase tracking-[0.16em] text-[var(--accent-primary)] mb-2">
                    Atmosphere Theme Override
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {THEME_PRESETS.map((theme) => (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => setInfiniteTheme(theme.id)}
                        aria-pressed={infiniteTheme === theme.id}
                        className="px-3 py-1.5 text-xs border cursor-pointer"
                        style={{
                          borderColor:
                            infiniteTheme === theme.id
                              ? 'var(--accent-highlight)'
                              : 'var(--border-subtle)',
                          backgroundColor:
                            infiniteTheme === theme.id
                              ? 'rgba(184,155,101,0.16)'
                              : 'var(--bg-secondary)',
                        }}
                      >
                        {theme.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <p className="font-mono-code text-xs uppercase tracking-[0.16em] text-[var(--accent-primary)] mb-2">
                  Reasoning Difficulty
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {DIFFICULTIES.map((diff) => {
                    const active = difficulty === diff.id;
                    return (
                      <button
                        key={diff.id}
                        type="button"
                        aria-pressed={active}
                        data-testid={`difficulty-${diff.id}`}
                        onClick={() => setDifficulty(diff.id)}
                        className="p-3 border text-left cursor-pointer transition-colors"
                        style={{
                          borderColor: active ? 'var(--accent-highlight)' : 'var(--border-subtle)',
                          backgroundColor: active
                            ? 'rgba(184,155,101,0.16)'
                            : 'var(--bg-secondary)',
                        }}
                      >
                        <div className="text-xs font-semibold text-[var(--text-primary)]">
                          {diff.label}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-1">
                          {diff.sublabel}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerateInfinite()}
                className="inline-flex items-center gap-2 px-6 py-3 text-xs uppercase tracking-[0.2em] font-semibold bg-[var(--accent-primary)] text-[#0a0b0f] hover:bg-[var(--accent-highlight)] disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                {generating ? 'Synthesizing Verified Case…' : 'Generate & Launch Mystery'}
              </button>
            </div>
          </section>
        )}

        {/* Daily Mystery */}
        {activeTab === 'daily' && (
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 noir-panel-brass p-6 flex flex-col justify-between gap-5">
              <div>
                <p className="font-mono-code text-xs uppercase tracking-[0.2em] text-[var(--accent-primary)]">
                  UTC Daily Seed · {utcDaily.dateKey}
                </p>
                <h2 className="font-display text-2xl mt-1">Daily Mystery — {utcDaily.dateKey}</h2>
                <p className="font-mono-code text-xs text-[var(--accent-info)] mt-1">
                  Seed: {utcDaily.seedString}
                </p>
                <p className="text-sm text-[var(--text-secondary)] mt-3 leading-relaxed">
                  Every detective receives the identical deterministic crime scene for this UTC
                  calendar day. Solve on your first run to extend your Bureau Daily Streak.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                {todayRecord?.completed ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono-code text-[var(--accent-highlight)]">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Today&apos;s Daily Completed · Grade {todayRecord.grade ?? 'A'} (
                    {todayRecord.score}/100)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono-code text-[var(--text-secondary)]">
                    <Flame className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
                    Today&apos;s Dispatch Open
                  </span>
                )}

                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void handleLaunchDaily()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs uppercase tracking-[0.18em] font-semibold bg-[var(--accent-primary)] text-[#0a0b0f] hover:bg-[var(--accent-highlight)] cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  {generating ? 'Loading Daily Seed…' : 'Open Daily Mystery'}
                </button>
              </div>
            </div>

            <div className="noir-panel p-6 flex flex-col gap-3">
              <h3 className="font-display text-lg">Local Daily Leaderboard</h3>
              {dailyRecords.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  No daily runs recorded yet. Complete today&apos;s UTC case to establish your local
                  score log.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {dailyRecords.slice(0, 8).map((rec) => (
                    <li
                      key={rec.dateKey}
                      className="flex items-center justify-between p-2.5 border border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
                    >
                      <span className="font-mono-code">{rec.dateKey}</span>
                      <span className="font-mono-code text-[var(--accent-highlight)]">
                        {rec.grade ?? '-'} · {rec.score}/100
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {/* Cold Case Mode */}
        {activeTab === 'cold' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {COLD_CASES.map((cold) => (
              <article
                key={cold.caseId}
                className="noir-panel p-6 flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="font-mono-code text-[11px] uppercase tracking-[0.2em] text-[var(--accent-info)]">
                    Archived Cold File · {cold.difficulty.toUpperCase()}
                  </p>
                  <h2 className="font-display text-xl mt-1">{cold.title}</h2>
                  {cold.subtitle && (
                    <p className="font-editorial italic text-base text-[var(--accent-highlight)] mt-1">
                      {cold.subtitle}
                    </p>
                  )}
                  <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
                    {cold.synopsis}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)]">
                  <span className="font-mono-code text-[11px] text-[var(--text-secondary)]">
                    {cold.characters.length} Suspects · {cold.evidence.length} Evidence Leads
                  </span>
                  <button
                    type="button"
                    onClick={() => launchCase(cold)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs uppercase tracking-[0.18em] font-semibold bg-[var(--accent-primary)] text-[#0a0b0f] hover:bg-[var(--accent-highlight)] cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    Reopen Cold File
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}

        {/* Saved Files */}
        {activeTab === 'saves' && (
          <section className="noir-panel p-6">
            <SaveSlotModal open embedded onClose={() => {}} onLoadSave={handleLoadSave} />
          </section>
        )}

        {/* Custom Packs */}
        {activeTab === 'custom' && (
          <section className="noir-panel p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl">Custom Authored Mystery Packs</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Create or import validated case JSON files inside Sandbox Case Studio.
                </p>
              </div>
              <Link
                to="/sandbox"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs uppercase tracking-[0.16em] bg-[var(--accent-primary)] text-[#0a0b0f] font-semibold no-underline"
              >
                <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                Open Case Studio
              </Link>
            </div>

            {customCasePacks.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)] py-4">
                No custom packs saved yet. Build one in Case Studio!
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {customCasePacks.map((pack) => (
                  <div
                    key={pack.caseId}
                    className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-mono-code text-[10px] uppercase text-[var(--accent-primary)]">
                        {pack.difficulty} · {pack.characters.length} suspects
                      </p>
                      <p className="text-sm font-semibold">{pack.title}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => launchCase(pack)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs bg-[var(--accent-primary)] text-[#0a0b0f] font-semibold cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      Launch
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
