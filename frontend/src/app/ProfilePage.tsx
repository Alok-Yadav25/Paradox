import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Flame,
  FolderPlus,
  Play,
  Shield,
  Trash2,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { GameTopNav } from '../components/GameTopNav';
import type { CaseCompletionRecord, GroundTruth } from '../game/core/types';
import { listCaseCompletions } from '../persistence/db';
import { useGameStore } from '../stores/useGameStore';
import { useProfileStore, type DetectiveRank } from '../stores/useProfileStore';

const RANK_THRESHOLDS: Array<{ rank: DetectiveRank; minXp: number; nextXp: number | null }> = [
  { rank: 'Cadet', minXp: 0, nextXp: 150 },
  { rank: 'Investigator', minXp: 150, nextXp: 500 },
  { rank: 'Inspector', minXp: 500, nextXp: 1200 },
  { rank: 'Senior Detective', minXp: 1200, nextXp: 2500 },
  { rank: 'Mastermind', minXp: 2500, nextXp: null },
];

const MILESTONE_CATALOG = [
  {
    id: 'first_case_solved',
    title: 'First Case Closed',
    description: 'Correctly convict a culprit with verified proof.',
  },
  {
    id: 'grade_s_verdict',
    title: 'Paradox Precision (Grade S)',
    description: 'Achieve an S-grade verdict with zero misleading red herrings.',
  },
  {
    id: 'daily_streak_3',
    title: 'Midnight Regular',
    description: 'Maintain a 3-day UTC Daily Mystery streak.',
  },
  {
    id: 'custom_architect',
    title: 'Case Architect',
    description: 'Import or author a validated custom mystery pack.',
  },
];

export function ProfilePage() {
  const navigate = useNavigate();
  const detectiveName = useProfileStore((s) => s.detectiveName);
  const xp = useProfileStore((s) => s.xp);
  const rank = useProfileStore((s) => s.rank);
  const currentStreak = useProfileStore((s) => s.currentStreak);
  const longestStreak = useProfileStore((s) => s.longestStreak);
  const lastDailyDateKey = useProfileStore((s) => s.lastDailyDateKey);
  const solvedCaseIds = useProfileStore((s) => s.solvedCaseIds);
  const achievements = useProfileStore((s) => s.achievements);
  const customCasePacks = useProfileStore((s) => s.customCasePacks);
  const setDetectiveName = useProfileStore((s) => s.setDetectiveName);
  const removeCustomCasePack = useProfileStore((s) => s.removeCustomCasePack);
  const startCase = useGameStore((s) => s.startCase);

  const [editingName, setEditingName] = useState<string | null>(null);
  const [nameSaved, setNameSaved] = useState(false);
  const [completions, setCompletions] = useState<CaseCompletionRecord[]>([]);

  const draftName = editingName ?? detectiveName;

  useEffect(() => {
    void listCaseCompletions()
      .then((rows) => setCompletions(rows))
      .catch(() => setCompletions([]));
  }, []);

  const currentRankInfo = RANK_THRESHOLDS.find((r) => r.rank === rank) ?? RANK_THRESHOLDS[0]!;
  const progressPct =
    currentRankInfo.nextXp === null
      ? 100
      : Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((xp - currentRankInfo.minXp) /
                Math.max(1, currentRankInfo.nextXp - currentRankInfo.minXp)) *
                100,
            ),
          ),
        );

  const handleSaveName = (event: React.FormEvent) => {
    event.preventDefault();
    setDetectiveName(draftName);
    setEditingName(null);
    setNameSaved(true);
    window.setTimeout(() => setNameSaved(false), 2000);
  };

  const handlePlayCustomPack = (pack: GroundTruth) => {
    startCase(pack);
    navigate('/play');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <GameTopNav
        title="Detective Dossier & Service Record"
        subtitle="Career rank, solved case archive, daily streaks, and custom mystery packs"
      />

      <main id="main-content" className="max-w-7xl w-full mx-auto px-6 py-8 flex flex-col gap-8">
        {/* Identity & Rank */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 noir-panel-brass p-6 flex flex-col gap-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="font-mono-code text-xs uppercase tracking-[0.2em] text-[var(--accent-primary)]">
                  Bureau Identification
                </p>
                <h2 className="font-display text-2xl mt-1">{detectiveName}</h2>
                <p className="text-sm text-[var(--accent-highlight)] mt-0.5 flex items-center gap-2">
                  <Shield className="w-4 h-4" aria-hidden="true" />
                  Rank: {rank} · {xp} XP
                </p>
              </div>

              <form onSubmit={handleSaveName} className="flex items-center gap-2">
                <label htmlFor="detective-name-input" className="sr-only">
                  Detective Name
                </label>
                <input
                  id="detective-name-input"
                  type="text"
                  maxLength={48}
                  value={draftName}
                  onChange={(e) => setEditingName(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[var(--border-strong)] bg-[var(--bg-secondary)] text-[var(--accent-highlight)] hover:bg-[var(--accent-primary)] hover:text-[#0a0b0f] cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  {nameSaved ? 'Updated' : 'Rename'}
                </button>
              </form>
            </div>

            <div>
              <div className="flex justify-between font-mono-code text-xs text-[var(--text-secondary)] mb-1.5">
                <span>Promotion Progress</span>
                <span>
                  {currentRankInfo.nextXp === null
                    ? 'Maximum Rank Achieved'
                    : `${xp} / ${currentRankInfo.nextXp} XP`}
                </span>
              </div>
              <div className="h-2.5 w-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent-primary)] transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs pt-1">
              <div className="p-3 border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                <p className="font-mono-code text-[10px] uppercase text-[var(--text-secondary)]">
                  Unique Cases Solved
                </p>
                <p className="text-xl font-display mt-1">{solvedCaseIds.length}</p>
              </div>
              <div className="p-3 border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                <p className="font-mono-code text-[10px] uppercase text-[var(--text-secondary)]">
                  Achievements
                </p>
                <p className="text-xl font-display mt-1">{achievements.length}</p>
              </div>
              <div className="p-3 border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                <p className="font-mono-code text-[10px] uppercase text-[var(--text-secondary)]">
                  Custom Packs
                </p>
                <p className="text-xl font-display mt-1">{customCasePacks.length}</p>
              </div>
            </div>
          </div>

          <div className="noir-panel p-6 flex flex-col justify-between gap-4">
            <div>
              <p className="font-mono-code text-xs uppercase tracking-[0.2em] text-[var(--accent-info)] flex items-center gap-2">
                <Flame className="w-4 h-4 text-[var(--accent-highlight)]" aria-hidden="true" />
                Daily Mystery Streak
              </p>
              <p className="font-display text-4xl mt-3 text-[var(--accent-highlight)]">
                {currentStreak} <span className="text-sm text-[var(--text-secondary)]">days</span>
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-2">
                Longest recorded UTC streak: <strong>{longestStreak}</strong> day(s)
              </p>
              {lastDailyDateKey && (
                <p className="font-mono-code text-[11px] text-[var(--text-secondary)] mt-1">
                  Last solved UTC date: {lastDailyDateKey}
                </p>
              )}
            </div>

            <Link
              to="/cases?mode=daily"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs uppercase tracking-[0.18em] border border-[var(--border-strong)] bg-[var(--bg-secondary)] text-[var(--accent-highlight)] hover:bg-[var(--accent-primary)] hover:text-[#0a0b0f] no-underline"
            >
              Open Today&apos;s Daily Mystery
            </Link>
          </div>
        </section>

        {/* Achievements */}
        <section className="noir-panel p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h2 className="font-display text-lg">Bureau Commendations</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {MILESTONE_CATALOG.map((milestone) => {
              const unlocked = achievements.find((a) => a.id === milestone.id);
              return (
                <div
                  key={milestone.id}
                  className="p-4 border transition-colors"
                  style={{
                    borderColor: unlocked ? 'var(--border-strong)' : 'var(--border-subtle)',
                    backgroundColor: unlocked ? 'rgba(184,155,101,0.1)' : 'var(--bg-secondary)',
                    opacity: unlocked ? 1 : 0.65,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{milestone.title}</span>
                    {unlocked ? (
                      <CheckCircle2
                        className="w-4 h-4 text-[var(--accent-highlight)]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Award className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1.5">
                    {milestone.description}
                  </p>
                  {unlocked && (
                    <p className="font-mono-code text-[10px] text-[var(--accent-primary)] mt-2">
                      Unlocked {new Date(unlocked.unlockedAt).toLocaleDateString()}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Solved Case Archive */}
        <section className="noir-panel p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg">Closed Case Ledger</h2>
            <span className="font-mono-code text-xs text-[var(--text-secondary)]">
              {completions.length} recorded resolution(s)
            </span>
          </div>

          {completions.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] py-4">
              No closed investigations on file yet. Launch a chapter or procedural mystery to begin
              your service ledger.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] font-mono-code text-[11px] uppercase text-[var(--text-secondary)]">
                    <th className="py-2 pr-4">Case Title</th>
                    <th className="py-2 pr-4">Mode</th>
                    <th className="py-2 pr-4">Difficulty</th>
                    <th className="py-2 pr-4">Grade</th>
                    <th className="py-2 pr-4">Score</th>
                    <th className="py-2">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {completions.map((rec) => (
                    <tr
                      key={rec.id}
                      className="border-b border-[var(--border-subtle)]/60 text-[var(--text-primary)]"
                    >
                      <td className="py-2.5 pr-4 font-medium">{rec.caseTitle}</td>
                      <td className="py-2.5 pr-4 uppercase font-mono-code">{rec.mode}</td>
                      <td className="py-2.5 pr-4 uppercase font-mono-code">{rec.difficulty}</td>
                      <td className="py-2.5 pr-4 font-display text-[var(--accent-highlight)]">
                        {rec.grade}
                      </td>
                      <td className="py-2.5 pr-4 font-mono-code">{rec.score}/100</td>
                      <td className="py-2.5 text-[var(--text-secondary)]">
                        {new Date(rec.completedAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Custom Case Packs */}
        <section className="noir-panel p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg">Custom Case Packs</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Validated user-authored cases stored locally in your IndexedDB profile.
              </p>
            </div>
            <Link
              to="/sandbox"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs uppercase tracking-[0.16em] border border-[var(--border-strong)] bg-[var(--bg-secondary)] text-[var(--accent-highlight)] hover:bg-[var(--accent-primary)] hover:text-[#0a0b0f] no-underline"
            >
              <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Open Case Studio
            </Link>
          </div>

          {customCasePacks.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No custom case packs imported yet. Build or import one inside the Sandbox Case
              Creator.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {customCasePacks.map((pack) => (
                <div
                  key={pack.caseId}
                  className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-mono-code text-[10px] uppercase text-[var(--accent-primary)]">
                      {pack.difficulty} · {pack.characters.length} suspects · {pack.evidence.length}{' '}
                      clues
                    </p>
                    <p className="text-sm font-semibold mt-0.5">{pack.title}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handlePlayCustomPack(pack)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-[var(--accent-primary)] text-[#0a0b0f] font-semibold cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      Play
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCustomCasePack(pack.caseId)}
                      aria-label={`Delete custom case ${pack.title}`}
                      className="p-1.5 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-danger)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
