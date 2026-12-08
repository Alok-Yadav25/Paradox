import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Compass, Lightbulb, Search } from 'lucide-react';
import { getInvestigationSuggestion } from '../game/evidence/investigationSuggestion';
import { useGameStore } from '../stores/useGameStore';
import type { InvestigationTab } from './HudOverlay';

const STEPS = [
  [
    'Explore the scene',
    'Read the briefing and visit unlocked locations. Click objects in the scene or use the labelled hotspot buttons below it. Observe highlights objects; you never need to find a tiny pixel.',
  ],
  [
    'Collect and inspect',
    'Open each exhibit, rotate or zoom if useful, then inspect its detail buttons. Collecting an object and understanding its details are different steps. Your journal keeps the findings.',
  ],
  [
    'Interview witnesses',
    'Select a person and topic, ask a suggested or custom question, and revisit their account. Choose a collected exhibit to present evidence or challenge a contradiction. Nervousness alone is never proof.',
  ],
  [
    'Analyse and connect',
    'Complete an exhibit’s puzzle in the Forensic Lab and log the finding. On the Evidence Board, pin people and evidence, then create labelled connections. Your hypotheses can be wrong; Undo and Redo let you revise them.',
  ],
  [
    'Reconstruct the timeline',
    'Move known event cards with their arrows or drag them, add witness claims, and validate the sequence. Mark disputed claims when evidence challenges them. New discoveries reveal more events.',
  ],
  [
    'Build a supported accusation',
    'Select a suspect, motive and opportunity. Attach relevant exhibits, contradictory testimony and key events, and write your explanation. Submitting ends this investigation and reveals the outcome, so review your work first.',
  ],
];
const FAQ = [
  {
    id: 'hints',
    title: 'I am stuck. What should I do next?',
    answer:
      'Use the suggestion above for a spoiler-free next step. For stronger guidance, open Hint in the game. Hints progress from a general direction to a specific connection. Timed investigations allow three hints. Recheck inspected details, forensic findings, witness alibis, and newly unlocked locations.',
  },
  {
    id: 'locked',
    title: 'Why is a location locked?',
    answer:
      'Some locations require a discovered key exhibit or fact. Follow leads at unlocked locations, inspect each detail, and revisit witnesses with relevant evidence. The location strip shows which rooms are available.',
  },
  {
    id: 'saving',
    title: 'How do saving and recovery work?',
    answer:
      'Progress saves automatically after meaningful changes. Save opens manual slots and JSON archive import/export. Continue Investigation resumes your latest valid checkpoint. Saves belong to this browser and device; export an archive before clearing browser data or changing devices.',
  },
  {
    id: 'connection',
    title: 'Why is optional AI unavailable?',
    answer:
      'The complete mystery is playable offline. In Settings, enable AI Enhancement and use Verify AI Connection. For local setup, run ./scripts/dev.sh from the project root to start both servers. Keep GROQ_API_KEY in the server .env, set GROQ_MODEL to an available model, and restart after changing it. An invalid key, unavailable model, exhausted quota or temporary outage uses offline dialogue without losing progress. An offline-only build intentionally skips server calls.',
  },
  {
    id: 'performance',
    title: 'The scene is slow or 3D is unavailable.',
    answer:
      'Choose Low or Medium quality in Settings, reduce effects, and close other demanding tabs. WebGL-unavailable browsers automatically use the simplified 2D view. All essential evidence and investigation tools remain accessible.',
  },
  {
    id: 'audio',
    title: 'I cannot hear audio, or I want a quieter experience.',
    answer:
      'Audio begins after a click or key press. Check mute and Master Volume, then adjust music, effects, environment and voices independently. Subtitles and the low-stimulation audio setting are available in Settings. Sound is never required to solve a case.',
  },
  {
    id: 'fairness',
    title: 'Can I trust a witness’s mood or the AI?',
    answer:
      'A character’s emotions are fictional narrative behaviour, not a lie detector. Innocent people can be anxious and guilty people calm. Support your conclusion with case evidence, forensic findings and contradictions. Optional AI changes phrasing; the game rules determine facts and the verdict.',
  },
  {
    id: 'mobile',
    title: 'How do I play with touch or keyboard?',
    answer:
      'On mobile, tap the tools along the bottom and swipe the location strip horizontally. Use labelled hotspot buttons to inspect objects. Keyboard users can Tab through controls and press Enter or Space. Dialogs keep focus inside them; Escape closes dismissible dialogs.',
  },
];
const KEYS = [
  ['1–7', 'Explore, Interview, Board, Timeline, Lab, Journal, Accuse'],
  ['O', 'Toggle observation assistance'],
  ['H', 'Open progressive hints'],
  ['P', 'Toggle photo mode'],
  ['M', 'Mute or unmute audio'],
  ['Esc', 'Pause, or close the current dismissible dialog'],
  ['Tab / Shift+Tab', 'Move keyboard focus forward or backward'],
  ['Enter / Space', 'Activate the focused control'],
];

export function HelpGuide({ onSelectTool }: { onSelectTool?: (tool: InvestigationTab) => void }) {
  const game = useGameStore();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | 'play' | 'support'>('all');
  const matches = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase());
  const suggestion = useMemo(
    () =>
      game.activeCase && game.currentPhase !== 'resolved'
        ? getInvestigationSuggestion(game.activeCase, game)
        : null,
    [game],
  );
  const steps = category === 'support' ? [] : STEPS.filter((step) => matches(step.join(' ')));
  const questions =
    category === 'play' ? [] : FAQ.filter((faq) => matches(faq.title + ' ' + faq.answer));
  return (
    <div className="flex flex-col gap-6 min-w-0">
      <section
        aria-label="Investigation suggestion"
        className="border border-[var(--border-strong)] bg-[var(--bg-secondary)] p-5"
      >
        <p className="font-mono-code text-xs text-[var(--accent-highlight)] uppercase tracking-wider flex gap-2 items-center">
          <Lightbulb size={15} aria-hidden="true" /> Your next step
        </p>
        <h3 className="font-display text-lg mt-2">
          {suggestion?.title ?? 'Start with a single case'}
        </h3>
        <p className="text-sm text-[var(--text-secondary)] mt-2">
          {suggestion?.message ??
            'Choose Chapter I from the Case Archive for your first investigation. Standard mode is untimed, so you can explore at your own pace.'}
        </p>
        {suggestion && onSelectTool ? (
          <button
            type="button"
            className="mt-3 min-h-11 border border-[var(--border-strong)] px-4 py-2 text-sm text-[var(--accent-highlight)]"
            onClick={() => onSelectTool(suggestion.tool)}
          >
            {suggestion.label}
          </button>
        ) : (
          <Link
            to={suggestion ? '/play' : '/cases?mode=story'}
            className="inline-flex mt-3 min-h-11 items-center text-sm text-[var(--accent-highlight)] underline"
          >
            {suggestion ? 'Resume investigation' : 'Choose your first case'}
          </Link>
        )}
      </section>
      <div className="flex flex-wrap gap-3 items-center">
        <label className="relative basis-full sm:basis-auto sm:flex-1 min-w-0">
          <span className="sr-only">Search help</span>
          <Search
            size={16}
            className="absolute left-3 top-3.5 text-[var(--text-secondary)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search controls, evidence, saves, connection…"
            className="w-full min-h-11 pl-10 pr-3 border border-[var(--border-subtle)] bg-[var(--bg-primary)] text-sm"
          />
        </label>
        <div role="group" aria-label="Help categories" className="flex flex-wrap gap-2">
          {(
            [
              ['all', 'All'],
              ['play', 'How to Play'],
              ['support', 'Troubleshooting'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={category === id}
              onClick={() => setCategory(id)}
              className="min-h-11 px-3 py-2 text-xs border border-[var(--border-subtle)] aria-pressed:border-[var(--accent-primary)] aria-pressed:text-[var(--accent-highlight)]"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {steps.length > 0 && (
        <section aria-labelledby="how-to-play-title">
          <h2 id="how-to-play-title" className="font-display text-xl flex gap-2 items-center">
            <Compass size={20} aria-hidden="true" />
            How to Play
          </h2>
          <ol className="grid md:grid-cols-2 gap-3 mt-4">
            {steps.map(([title, body]) => (
              <li
                key={title}
                className="border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4"
              >
                <p className="font-mono-code text-xs text-[var(--accent-highlight)]">
                  0{STEPS.findIndex((step) => step[0] === title) + 1}
                </p>
                <h3 className="font-display mt-2">{title}</h3>
                <p className="text-sm text-[var(--text-secondary)] mt-2 leading-relaxed">{body}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
      {!query && category !== 'support' && (
        <section aria-labelledby="controls-title">
          <h2 id="controls-title" className="font-display text-xl">
            Controls
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-2">
            Shortcuts work during an investigation, outside text fields and dialogs.
          </p>
          <dl className="grid sm:grid-cols-2 gap-x-6 mt-3">
            {KEYS.map(([key, label]) => (
              <div
                key={key}
                className="flex items-start gap-3 py-3 border-b border-[var(--border-subtle)]"
              >
                <dt className="shrink-0 border border-[var(--border-strong)] px-2 py-1 font-mono-code text-xs text-[var(--accent-highlight)]">
                  {key}
                </dt>
                <dd className="text-sm text-[var(--text-secondary)]">{label}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {questions.length > 0 && (
        <section aria-labelledby="help-title">
          <h2 id="help-title" className="font-display text-xl flex gap-2 items-center">
            <BookOpen size={20} aria-hidden="true" />
            Help & troubleshooting
          </h2>
          <div className="mt-4 divide-y divide-[var(--border-subtle)]">
            {questions.map((faq) => (
              <details
                key={faq.id}
                id={faq.id}
                open={query.trim().length > 0 || undefined}
                className="py-4"
              >
                <summary className="cursor-pointer text-sm font-semibold min-h-8 text-[var(--text-primary)]">
                  {faq.title}
                </summary>
                <p className="mt-3 text-sm text-[var(--text-secondary)] leading-relaxed">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </section>
      )}
      {!steps.length && !questions.length && (
        <p
          role="status"
          className="p-4 border border-[var(--border-subtle)] text-sm text-[var(--text-secondary)]"
        >
          No matching help. Try “evidence”, “save”, “audio”, or choose another category.
        </p>
      )}
    </div>
  );
}
