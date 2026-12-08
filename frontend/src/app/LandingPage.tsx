import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  Fingerprint,
  FlaskConical,
  Gavel,
  GitBranch,
  MessageSquare,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { audioEngine } from '../audio';
import { CharacterPortrait2D } from '../characters/CharacterPortrait2D';
import { CreatorCredit, GitHubProfileLink } from '../components/CreatorCredit';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { THEME_PRESETS } from '../components/themePresets';
import { WebsiteNavbar } from '../components/WebsiteNavbar';
import type { SaveGameFile } from '../game/core/types';
import { CAMPAIGN_CHAPTERS, CHAPTER_1_MIDNIGHT_CALLER } from '../game/generation';
import { resolveCaseFromSave } from '../hooks/resolveCaseFromSave';
import { useAudioSync } from '../hooks/useAudioSync';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { listValidSaves } from '../persistence/db';
import { SceneViewport } from '../scenes/SceneViewport';
import { useGameStore } from '../stores/useGameStore';
import { useProfileStore } from '../stores/useProfileStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import '../styles/landing.css';

const MECHANICS = [
  {
    title: 'Look closer.',
    name: 'Explore the scene',
    description:
      'Rain on the windows. A drawer left open. Discover the objects everyone else walked past.',
    icon: Compass,
  },
  {
    title: 'Question everything.',
    name: 'Interview the suspects',
    description:
      'Listen to their stories. Build trust, present evidence, and hear what changes the second time.',
    icon: MessageSquare,
  },
  {
    title: 'Follow the trace.',
    name: 'Work the forensic lab',
    description:
      'Reveal hidden writing, align fractured mechanisms, and turn an observation into a finding.',
    icon: FlaskConical,
  },
  {
    title: 'Make the connection.',
    name: 'Build your evidence board',
    description:
      'Pin people, exhibits, and possibilities. Follow a thread, change your mind, and try another.',
    icon: GitBranch,
  },
  {
    title: 'Find the missing minute.',
    name: 'Reconstruct the timeline',
    description:
      'Put accounts side by side. Rebuild the evening until the impossible alibi begins to unravel.',
    icon: Clock,
  },
  {
    title: 'Stand behind your case.',
    name: 'Make an accusation',
    description:
      'A name is only the beginning. Prove the motive, the opportunity, and the story the evidence tells.',
    icon: Gavel,
  },
];
const MODES = [
  {
    name: 'The campaign',
    label: 'Follow the story',
    text: 'Begin with The Midnight Caller, then explore the Bureau’s chapter files.',
    route: '/cases?mode=story',
    icon: Fingerprint,
  },
  {
    name: 'Infinite investigations',
    label: 'A different night. A different truth.',
    text: 'Generate a mystery, choose your difficulty, and share its seed with a friend.',
    route: '/cases?mode=infinite',
    icon: GitBranch,
  },
  {
    name: 'The daily mystery',
    label: 'One case. Every detective.',
    text: 'A shared case each day, with your own local record of how it unfolded.',
    route: '/cases?mode=daily',
    icon: Clock,
  },
  {
    name: 'Cold cases',
    label: 'Some secrets outlive their witnesses.',
    text: 'Reopen an archived file and piece together what the original inquiry missed.',
    route: '/cases?mode=cold',
    icon: Eye,
  },
  {
    name: 'Against the clock',
    label: 'When every minute matters.',
    text: 'An optional countdown and three hints. The standard investigation stays untimed.',
    route: '/cases?mode=story&timed=1',
    icon: AudioLines,
  },
  {
    name: 'The case studio',
    label: 'Write the mystery yourself.',
    text: 'Create suspects, places, and clues. Validate your case before playing or exporting it.',
    route: '/sandbox',
    icon: Compass,
  },
];
const DIFFICULTY_NAMES = {
  standard: 'Rookie',
  detective: 'Investigator',
  inspector: 'Master Detective',
  mastermind: 'Paradox',
};

function ClockExhibit({ inspected }: { inspected: boolean }) {
  return (
    <svg
      className="clock-exhibit"
      viewBox="0 0 320 320"
      role="img"
      aria-label={
        inspected
          ? 'Inspected clock mechanism showing a fracture at 22:18'
          : 'Brass clock face with hands set to 22:45'
      }
    >
      <defs>
        <radialGradient id="clock-metal">
          <stop offset="0" stopColor="#aa8c54" />
          <stop offset=".7" stopColor="#4b3c25" />
          <stop offset="1" stopColor="#ba9a61" />
        </radialGradient>
        <radialGradient id="clock-face">
          <stop stopColor="#272720" />
          <stop offset="1" stopColor="#101415" />
        </radialGradient>
      </defs>
      <circle cx="160" cy="160" r="141" fill="url(#clock-metal)" />
      <circle cx="160" cy="160" r="132" fill="#101316" stroke="#c0a470" strokeWidth=".6" />
      <circle cx="160" cy="160" r="122" fill="url(#clock-face)" stroke="#796642" />
      {Array.from({ length: 60 }, (_, i) => (
        <line
          key={i}
          x1="160"
          y1="43"
          x2="160"
          y2={i % 5 === 0 ? 56 : 48}
          stroke={i % 5 === 0 ? '#c3ac7c' : '#635c4b'}
          strokeWidth={i % 5 === 0 ? 2 : 1}
          transform={`rotate(${i * 6} 160 160)`}
        />
      ))}
      {['XII', 'III', 'VI', 'IX'].map((text, i) => (
        <text
          key={text}
          x={[160, 251, 160, 69][i]}
          y={[83, 167, 253, 167][i]}
          fill="#c2b28f"
          textAnchor="middle"
          fontFamily="Georgia,serif"
          fontSize="21"
        >
          {text}
        </text>
      ))}
      <line
        x1="160"
        y1="160"
        x2={inspected ? 124 : 115}
        y2={inspected ? 127 : 122}
        stroke="#e1d4b8"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <line
        x1="160"
        y1="160"
        x2={inspected ? 242 : 71}
        y2={inspected ? 189 : 160}
        stroke="#d3bc8c"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="160" cy="160" r="7" fill="#b69a63" />
      <path
        d="M190 275 181 233 196 204 183 181 194 166"
        fill="none"
        stroke={inspected ? '#c27b72' : '#565043'}
        strokeWidth={inspected ? 2.2 : 1}
      />
      {inspected && (
        <circle cx="187" cy="223" r="27" fill="none" stroke="#9ab9b1" strokeDasharray="3 5" />
      )}
    </svg>
  );
}

export function LandingPage() {
  const navigate = useNavigate();
  const startCase = useGameStore((s) => s.startCase);
  const restoreFromSave = useGameStore((s) => s.restoreFromSave);
  const customCasePacks = useProfileStore((s) => s.customCasePacks);
  const themePreset = useSettingsStore((s) => s.themePreset);
  const setThemePreset = useSettingsStore((s) => s.setThemePreset);
  const { reducedMotion } = useReducedMotion();
  const { playHover, playSelect } = useAudioSync();
  const [latestSave, setLatestSave] = useState<SaveGameFile | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [liveScene, setLiveScene] = useState(false);
  const [inspected, setInspected] = useState(false);
  const [selectedAlibi, setSelectedAlibi] = useState<string | null>(null);
  const [selectedCharacterId, setSelectedCharacterId] = useState(
    CHAPTER_1_MIDNIGHT_CALLER.characters[0]!.id,
  );
  const character = CHAPTER_1_MIDNIGHT_CALLER.characters.find(
    (person) => person.id === selectedCharacterId,
  )!;
  const solved = inspected && selectedAlibi === 'char_julian_knox';

  useEffect(() => {
    let active = true;
    void listValidSaves()
      .then(({ saves }) => {
        if (active) setLatestSave(saves[0] ?? null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const begin = () => {
    playSelect();
    startCase(CHAPTER_1_MIDNIGHT_CALLER);
    navigate('/play');
  };
  const resume = async () => {
    playSelect();
    if (!latestSave) {
      navigate('/cases?mode=saves');
      return;
    }
    try {
      restoreFromSave(await resolveCaseFromSave(latestSave, customCasePacks), latestSave);
      navigate('/play');
    } catch (error) {
      setResumeError(
        error instanceof Error ? error.message : 'This checkpoint could not be restored.',
      );
    }
  };
  const inspect = () => {
    setInspected(true);
    audioEngine.playSfx('evidence_discovery');
  };
  const compare = (id: string) => {
    if (!inspected) return;
    setSelectedAlibi(id);
    audioEngine.playSfx(id === 'char_julian_knox' ? 'contradiction_sting' : 'ui_select');
  };

  return (
    <div className="paradox-landing" data-atmosphere={themePreset}>
      <WebsiteNavbar />
      <main id="main-content">
        <section className="premium-hero" id="hero" aria-label="Welcome to Vesper City">
          <div className="hero-art" aria-hidden="true">
            <img
              src="/assets/images/vesper-study-hero.webp"
              alt=""
              width="1672"
              height="941"
              fetchPriority="high"
            />
            {liveScene && (
              <div className="hero-live-scene">
                <ErrorBoundary compact fallbackTitle="Study illustration active">
                  <SceneViewport
                    sceneId="hero_desk"
                    interactive={false}
                    showHotspotBar={false}
                    themePreset={themePreset}
                    reducedMotion={reducedMotion}
                    className="h-full w-full"
                  />
                </ErrorBoundary>
              </div>
            )}
          </div>
          <div className="hero-scrim" aria-hidden="true" />
          <div className="hero-grid" aria-hidden="true" />
          <div className="hero-content landing-container">
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.6 }}
              className="hero-copy"
            >
              <p className="landing-eyebrow">
                <span className="signal-dot" /> An independent detective experience
              </p>
              <h1>
                PARADOX<span>The art of deception.</span>
              </h1>
              <p className="hero-tagline">
                Everyone has a secret.
                <br />
                Not everyone has a motive.
              </p>
              <p className="hero-description">
                A city of beautiful lies. A case that won’t let go.
                <br className="desktop-break" /> Enter Vesper City, follow the evidence, and find
                the truth hiding in plain sight.
              </p>
              <div className="hero-actions">
                <button
                  className="landing-button landing-button-gold"
                  type="button"
                  onClick={begin}
                  onMouseEnter={playHover}
                >
                  <Play size={15} aria-hidden="true" />
                  Begin Investigation
                  <ArrowUpRight size={17} aria-hidden="true" />
                </button>
                <a className="landing-text-link" href="#preview" onMouseEnter={playHover}>
                  Try a deduction <ArrowRight size={17} aria-hidden="true" />
                </a>
              </div>
              <div className="hero-assurances">
                <span>
                  <ShieldCheck size={13} aria-hidden="true" />
                  Free to play
                </span>
                <span>Single player</span>
                <span>Playable offline</span>
              </div>
              {resumeError && (
                <p role="alert" className="landing-feedback">
                  {resumeError}
                </p>
              )}
              <CreatorCredit className="hero-credit" />
            </motion.div>
            <div className="hero-side-note">
              <span>Vesper City</span>
              <span>22:45 · A call in the dark</span>
            </div>
            <button
              type="button"
              className="live-scene-toggle"
              aria-pressed={liveScene}
              onClick={() => setLiveScene((value) => !value)}
            >
              <span className={liveScene ? 'signal-dot' : 'scene-toggle-dot'} />
              {liveScene ? '3D study · on' : 'Enter the 3D study'}
              <Compass size={14} aria-hidden="true" />
            </button>
          </div>
          <div className="hero-case-bar landing-container">
            <a href="#intro" className="hero-scroll">
              <ArrowDown size={17} aria-hidden="true" />
              <span>Look beneath the surface</span>
            </a>
            <button
              type="button"
              className="hero-case-link"
              onClick={latestSave ? () => void resume() : begin}
            >
              <span className="case-number">{latestSave ? 'RESUME' : 'CASE / 001'}</span>
              <span>
                <small>{latestSave ? 'Your investigation awaits' : 'Your first assignment'}</small>
                <strong>{latestSave?.caseTitle ?? 'The Midnight Caller'}</strong>
              </span>
              <ArrowUpRight size={20} aria-hidden="true" />
            </button>
          </div>
        </section>

        <section id="intro" className="landing-intro landing-container landing-section">
          <div>
            <p className="landing-eyebrow">01 / Welcome to the Bureau</p>
            <h2 className="landing-heading">
              The city keeps its secrets.
              <br />
              <em>Until you arrive.</em>
            </h2>
          </div>
          <div className="intro-prose">
            <p>
              Behind the rain-streaked windows of Vesper City, everyone has a version of the truth.
              Your job is to find the one the evidence can support.
            </p>
            <p>
              Search intimate crime scenes. Question people with something to lose. Connect a
              forgotten detail to an impossible alibi. Take your time—the standard investigation has
              no clock to beat.
            </p>
            <Link to="/help" className="landing-text-link">
              Your detective’s field guide <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <blockquote className="landing-manifesto">
            “Every lie leaves a trace.”<span>Observe. Question. Connect. Accuse.</span>
          </blockquote>
        </section>

        <section id="preview" className="landing-preview landing-section">
          <div className="landing-container">
            <div className="landing-section-head">
              <div>
                <p className="landing-eyebrow">02 / A small contradiction</p>
                <h2 className="landing-heading">
                  One detail.
                  <br />
                  <em>Two very different stories.</em>
                </h2>
              </div>
              <p className="section-aside">
                Try the first deduction yourself.
                <br />
                Inspect the clock, then compare the accounts.
              </p>
            </div>
            <div className="deduction-workspace">
              <div className="exhibit-dossier">
                <div className="dossier-meta">
                  <span>Exhibit A–01</span>
                  <span>Blackwood Manor</span>
                </div>
                <ClockExhibit inspected={inspected} />
                <div className="exhibit-caption">
                  <span className="landing-eyebrow">The study clock</span>
                  <h3>A minute out of place.</h3>
                  <p>
                    The hands read <strong>22:45</strong>. The mechanism may tell another story.
                  </p>
                </div>
                <button
                  type="button"
                  className="landing-button landing-button-outline"
                  onClick={inspect}
                >
                  <Eye size={16} aria-hidden="true" />
                  {inspected ? 'Mechanism inspected' : 'Inspect Clock Mechanism'}
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
                {inspected && (
                  <div role="status" className="inspection-finding">
                    <Fingerprint size={17} aria-hidden="true" />
                    <p>
                      The pendulum sheared at the <strong>22:18</strong> gear notch. Fresh brass
                      filings suggest the hands were moved after impact.
                    </p>
                  </div>
                )}
              </div>
              <div className="testimony-dossier">
                <p className="landing-eyebrow">Witness accounts / Select the contradiction</p>
                {[
                  {
                    id: 'char_julian_knox',
                    name: 'Julian Knox',
                    role: 'Senior apprentice',
                    quote: 'I heard the study clock strike 22:45 when Arthur rang my extension.',
                  },
                  {
                    id: 'char_elena_rostova',
                    name: 'Elena Rostova',
                    role: 'Estate archivist',
                    quote:
                      'Shortly after 22:15, I heard the pendulum crack. There was no later chime.',
                  },
                ].map((account, index) => (
                  <button
                    key={account.id}
                    type="button"
                    disabled={!inspected}
                    aria-pressed={selectedAlibi === account.id}
                    onClick={() => compare(account.id)}
                    className={`testimony-choice ${selectedAlibi === account.id ? (solved ? 'is-correct' : 'is-disputed') : ''}`}
                  >
                    <span className="testimony-index">0{index + 1}</span>
                    <span>
                      <span className="testimony-person">
                        {account.name}
                        <small>{account.role}</small>
                      </span>
                      <span className="testimony-quote">“{account.quote}”</span>
                    </span>
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </button>
                ))}
                {!inspected && (
                  <p className="deduction-instruction">
                    <Eye size={14} aria-hidden="true" />
                    Inspect the mechanism to compare these statements.
                  </p>
                )}
                {solved && (
                  <div role="status" className="deduction-result">
                    <CheckCircle2 size={19} aria-hidden="true" />
                    <p>
                      <strong>Contradiction Exposed:</strong> A clock broken at 22:18 could not have
                      chimed at 22:45. A statement can be challenged; a complete accusation still
                      needs more proof.
                    </p>
                  </div>
                )}
                {selectedAlibi === 'char_elena_rostova' && (
                  <p role="status" className="landing-feedback">
                    Elena’s account supports the fracture. Compare the other statement with the
                    mechanism’s stopping time.
                  </p>
                )}
                <p className="deduction-footnote">
                  A taste of the investigation. Your full case begins with a fresh notebook.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="mechanics" className="landing-container landing-section">
          <div className="landing-section-head">
            <div>
              <p className="landing-eyebrow">03 / Trust your own reasoning</p>
              <h2 className="landing-heading">
                The evidence is there.
                <br />
                <em>The connection is yours.</em>
              </h2>
            </div>
            <Link to="/help" className="landing-text-link">
              How to play <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <div className="mechanics-editorial">
            {MECHANICS.map((item, index) => (
              <article key={item.name}>
                <div className="mechanic-icon">
                  <item.icon size={21} strokeWidth={1.4} aria-hidden="true" />
                </div>
                <span className="mechanic-number">0{index + 1}</span>
                <p className="landing-eyebrow">{item.name}</p>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="cases" className="landing-cases landing-section">
          <div className="landing-container">
            <div className="landing-section-head">
              <div>
                <p className="landing-eyebrow">04 / From the sealed archive</p>
                <h2 className="landing-heading">
                  Every file opens
                  <br />
                  <em>another possibility.</em>
                </h2>
              </div>
              <Link to="/cases?mode=story" className="landing-text-link">
                Browse the case archive <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <div className="case-file-grid">
              {CAMPAIGN_CHAPTERS.map((chapter, index) => (
                <button
                  key={chapter.caseId}
                  type="button"
                  className={`campaign-file campaign-file-${index + 1}`}
                  onClick={() => {
                    playSelect();
                    startCase(chapter);
                    navigate('/play');
                  }}
                >
                  <span className="case-file-tab">BUREAU FILE / 0{chapter.chapter}</span>
                  <span className="case-cover" aria-hidden="true">
                    <span className="case-cover-ring" />
                    <Fingerprint strokeWidth={0.7} size={92} />
                    <span className="case-cover-line" />
                  </span>
                  <span className="case-file-info">
                    <span className="case-file-meta">
                      {index === 0 ? 'Your first assignment' : `Chapter 0${chapter.chapter}`}
                      <span>{DIFFICULTY_NAMES[chapter.difficulty]}</span>
                    </span>
                    <strong>{chapter.title.replace(/^Chapter [IVX]+ — /, '')}</strong>
                    <span className="case-file-description">{chapter.subtitle}</span>
                    <span className="case-file-action">
                      Open case file <ArrowUpRight size={17} aria-hidden="true" />
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section id="characters" className="landing-container landing-section">
          <div className="landing-section-head">
            <div>
              <p className="landing-eyebrow">05 / Persons of interest</p>
              <h2 className="landing-heading">
                Listen carefully.
                <br />
                <em>People are complicated.</em>
              </h2>
            </div>
            <p className="section-aside">
              A hidden secret does not make a murderer.
              <br />
              An anxious witness may be telling the truth.
            </p>
          </div>
          <div className="suspect-dossier">
            <div className="suspect-photo">
              <span className="dossier-meta">Bureau personnel record</span>
              <CharacterPortrait2D character={character} size={220} />
              <span className="portrait-file-id">VESPER / PERSON OF INTEREST</span>
            </div>
            <div className="suspect-record">
              <div role="tablist" aria-label="Featured suspects" className="suspect-selector">
                {CHAPTER_1_MIDNIGHT_CALLER.characters.map((person, index) => (
                  <button
                    key={person.id}
                    id={`featured-${person.id}`}
                    type="button"
                    role="tab"
                    aria-selected={person.id === selectedCharacterId}
                    aria-controls="suspect-profile"
                    tabIndex={person.id === selectedCharacterId ? 0 : -1}
                    onClick={() => {
                      playSelect();
                      setSelectedCharacterId(person.id);
                    }}
                    onKeyDown={(event) => {
                      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
                      event.preventDefault();
                      const people = CHAPTER_1_MIDNIGHT_CALLER.characters;
                      const next =
                        event.key === 'Home'
                          ? 0
                          : event.key === 'End'
                            ? people.length - 1
                            : (index + (event.key === 'ArrowRight' ? 1 : -1) + people.length) %
                              people.length;
                      setSelectedCharacterId(people[next]!.id);
                      document.getElementById(`featured-${people[next]!.id}`)?.focus();
                    }}
                  >
                    {person.name}
                  </button>
                ))}
              </div>
              <div
                id="suspect-profile"
                role="tabpanel"
                aria-labelledby={`featured-${character.id}`}
              >
                <p className="landing-eyebrow">
                  {character.occupation} · Age {character.age}
                </p>
                <h3>{character.name}</h3>
                <p className="suspect-background">{character.background}</p>
                <blockquote>“{character.publicTestimony}”</blockquote>
                <span className="suspect-warning">An account to examine. Not a verdict.</span>
              </div>
            </div>
          </div>
        </section>

        <section id="modes" className="landing-modes landing-section">
          <div className="landing-container">
            <div className="landing-section-head">
              <div>
                <p className="landing-eyebrow">06 / Choose your next night</p>
                <h2 className="landing-heading">
                  The city never runs
                  <br />
                  <em>out of stories.</em>
                </h2>
              </div>
              <p className="section-aside">
                A first case, a daily ritual, or a mystery
                <br />
                you create yourself. Find your way in.
              </p>
            </div>
            <div className="mode-list">
              {MODES.map((mode, index) => (
                <Link
                  key={mode.name}
                  to={mode.route}
                  onMouseEnter={playHover}
                  className="mode-entry"
                >
                  <span className="mode-index">0{index + 1}</span>
                  <mode.icon size={23} strokeWidth={1.3} aria-hidden="true" />
                  <span className="mode-name">
                    <small>{mode.label}</small>
                    <strong>{mode.name}</strong>
                  </span>
                  <span className="mode-description">{mode.text}</span>
                  <ArrowUpRight size={20} aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section id="atmosphere" className="landing-container landing-section">
          <div className="landing-section-head">
            <div>
              <p className="landing-eyebrow">07 / Set the atmosphere</p>
              <h2 className="landing-heading">Your kind of noir.</h2>
            </div>
            <p className="section-aside">
              Choose a palette for your next investigation.
              <br />
              High contrast is always available.
            </p>
          </div>
          <div className="atmosphere-selector">
            {THEME_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={themePreset === preset.id}
                className="atmosphere-option"
                onClick={() => {
                  playSelect();
                  setThemePreset(preset.id);
                }}
              >
                <span className="atmosphere-colors" aria-hidden="true">
                  {preset.swatches.map((color) => (
                    <span key={color} style={{ background: color }} />
                  ))}
                </span>
                <span>{preset.label}</span>
                {themePreset === preset.id && <Check size={15} aria-hidden="true" />}
              </button>
            ))}
          </div>
        </section>

        <section className="landing-final">
          <div className="final-ornament" aria-hidden="true">
            <Fingerprint size={78} strokeWidth={0.7} />
          </div>
          <p className="landing-eyebrow">Your desk. Your case. Your conclusion.</p>
          <h2>
            The truth is waiting.
            <br />
            <em>Are you?</em>
          </h2>
          <p>No account. No subscription. Just you and the evidence.</p>
          <button type="button" className="landing-button landing-button-gold" onClick={begin}>
            <Play size={15} aria-hidden="true" />
            Begin Investigation
            <ArrowUpRight size={17} aria-hidden="true" />
          </button>
          <Link className="landing-text-link" to="/help">
            Read the field guide <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </section>
      </main>
      <footer className="landing-footer">
        <div className="landing-container">
          <div className="footer-top">
            <a href="#hero" className="footer-brand">
              PARADOX<span>THE ART OF DECEPTION</span>
            </a>
            <nav aria-label="Footer navigation">
              <Link to="/menu">Enter the Bureau</Link>
              <Link to="/cases">Case archive</Link>
              <Link to="/help">How to Play & Help</Link>
              <Link to="/settings">Settings</Link>
              <Link to="/credits">Credits</Link>
            </nav>
          </div>
          <div className="footer-bottom">
            <CreatorCredit />
            <span>© 2026 PARADOX · All cases and characters are fictional.</span>
            <GitHubProfileLink />
          </div>
        </div>
      </footer>
    </div>
  );
}
