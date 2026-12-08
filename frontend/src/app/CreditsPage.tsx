import { CreatorCredit } from '../components/CreatorCredit';
import { Link } from 'react-router-dom';
import { BookOpen, Cpu, Music2, ShieldCheck, Type, Volume2 } from 'lucide-react';
import { GameTopNav } from '../components/GameTopNav';

const AUDIO_CREDITS = [
  {
    group: 'Music Stems (6 Seamless Loops)',
    files:
      'menu_minimal_piano.wav, exploration_drone.wav, interrogation_tension.wav, accusation_escalation.wav, resolution_success.wav, resolution_failure.wav',
    source: 'Original Python 3.12 DSP Synthesis (scripts/generate_audio_assets.py)',
    license: 'CC0 1.0 / MIT',
  },
  {
    group: 'Environmental & Spatial Foley (11 Assets)',
    files:
      'rain_window.wav, fluorescent_hum.wav, distant_thunder.wav, clock_tick.wav, paper_rustle.wav, door_creak.wav, footstep_wood.wav, evidence_discovery.wav, contradiction_sting.wav, ui_hover.wav, ui_select.wav',
    source: 'Original Python 3.12 DSP Synthesis (scripts/generate_audio_assets.py)',
    license: 'CC0 1.0 / MIT',
  },
];

const FONT_CREDITS = [
  {
    name: 'Cinzel',
    author: 'The Cinzel Project Authors / Natanael Gama',
    packageName: '@fontsource/cinzel',
    license: 'SIL Open Font License 1.1 (OFL-1.1)',
  },
  {
    name: 'Cormorant Garamond',
    author: 'The Cormorant Project Authors / Christian Thalmann',
    packageName: '@fontsource/cormorant-garamond',
    license: 'SIL Open Font License 1.1 (OFL-1.1)',
  },
  {
    name: 'Manrope',
    author: 'The Manrope Project Authors / Mikhail Sharanda',
    packageName: '@fontsource/manrope',
    license: 'SIL Open Font License 1.1 (OFL-1.1)',
  },
  {
    name: 'IBM Plex Mono',
    author: 'IBM Corp. / Mike Abbink & Bold Monday',
    packageName: '@fontsource/ibm-plex-mono',
    license: 'SIL Open Font License 1.1 (OFL-1.1)',
  },
];

const GRAPHICS_CREDITS = [
  {
    asset: 'Vesper study hero artwork',
    origin:
      'Original artwork generated for PARADOX with the built-in OpenAI image-generation tool; optimized and bundled locally as WebP.',
    license: 'Generated project artwork; provider terms apply (see ASSET_LICENSES.md).',
  },
  {
    asset: 'Procedural Wood, Brass & Dossier Parchment Textures',
    origin: 'Runtime HTML5 Canvas2D & THREE.CanvasTexture synthesis (frontend/src/shaders/)',
    license: 'MIT / CC0 1.0',
  },
  {
    asset: 'Rain-Streaked Window, Dust Motes, Wet Asphalt & Flicker GLSL Shaders',
    origin: 'Custom GLSL ShaderMaterial pipelines (frontend/src/shaders/)',
    license: 'MIT / CC0 1.0',
  },
  {
    asset: '3D Crime Scene Architecture, Desk Props & Articulated Noir Silhouettes',
    origin:
      'Programmatic Three.js & React Three Fiber geometry (frontend/src/scenes/, src/characters/)',
    license: 'MIT / CC0 1.0',
  },
  {
    asset: 'Lucide UI Vector Icons & Howler.js Audio Runtime',
    origin: 'lucide-react (ISC License) · howler (MIT License)',
    license: 'ISC / MIT',
  },
];

/**
 * Credits & Asset Provenance Screen accurately reflecting `ASSET_LICENSES.md`.
 */
export function CreditsPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <GameTopNav
        title="Credits & Asset Provenance"
        subtitle="Full local-first attribution & license manifest aligned with ASSET_LICENSES.md"
      />

      <main id="main-content" className="max-w-6xl w-full mx-auto px-6 py-8 flex flex-col gap-8">
        <section className="noir-panel-brass p-6 sm:p-8 flex flex-col gap-3">
          <div className="flex items-center gap-2 font-mono-code text-xs uppercase tracking-[0.2em] text-[var(--accent-primary)]">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            100% Local & Offline Asset Provenance
          </div>
          <h2 className="font-display text-2xl">PARADOX — The Art of Deception</h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-3xl leading-relaxed">
            Every audio cue, typographical weight, procedural surface texture, GLSL atmospheric
            shader, and 3D noir silhouette in PARADOX is locally bundled or deterministically
            synthesized at runtime. Zero external CDN media fetches or copyrighted third-party
            downloads occur.
          </p>
        </section>

        <section
          aria-labelledby="creator-name"
          className="noir-panel-brass p-6 sm:p-8 flex flex-col gap-3"
        >
          <p className="font-mono-code text-xs uppercase tracking-[0.2em] text-[var(--accent-primary)]">
            The creator
          </p>
          <h2 id="creator-name" className="font-display text-2xl">
            Made by Alok Yadav
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            An independent detective experience, crafted with a love of mysteries and the details
            that bring them to life.
          </p>
          <CreatorCredit />
        </section>

        {/* Audio Synthesis */}
        <section className="noir-panel p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Music2 className="w-5 h-5 text-[var(--accent-primary)]" aria-hidden="true" />
            <h2 className="font-display text-lg">
              Original Synthesized Audio (ASSET_LICENSES.md §1)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {AUDIO_CREDITS.map((entry) => (
              <div
                key={entry.group}
                className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{entry.group}</h3>
                  <span className="font-mono-code text-[10px] px-2 py-0.5 border border-[var(--border-strong)] text-[var(--accent-highlight)]">
                    {entry.license}
                  </span>
                </div>
                <p className="font-mono-code text-[11px] text-[var(--text-secondary)] break-words">
                  {entry.files}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">{entry.source}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Typography */}
        <section className="noir-panel p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Type className="w-5 h-5 text-[var(--accent-primary)]" aria-hidden="true" />
            <h2 className="font-display text-lg">
              Locally Bundled Typography (ASSET_LICENSES.md §2)
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FONT_CREDITS.map((font) => (
              <div
                key={font.name}
                className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{font.name}</span>
                  <span className="font-mono-code text-[10px] text-[var(--accent-highlight)]">
                    {font.license}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">Creator: {font.author}</p>
                <p className="font-mono-code text-[11px] text-[var(--accent-info)]">
                  {font.packageName}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Procedural 3D & Shaders */}
        <section className="noir-panel p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-[var(--accent-info)]" aria-hidden="true" />
            <h2 className="font-display text-lg">
              Procedural Shaders, 3D Geometry & Runtimes (ASSET_LICENSES.md §3–5)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {GRAPHICS_CREDITS.map((item) => (
              <div
                key={item.asset}
                className="p-4 border border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{item.asset}</span>
                  <span className="font-mono-code text-[10px] text-[var(--accent-highlight)] shrink-0">
                    {item.license}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{item.origin}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Engine & Speech Note */}
        <section className="noir-panel p-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-3">
            <Volume2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
            <span>
              Optional character speech uses the end-user browser&apos;s built-in{' '}
              <code>window.speechSynthesis</code> API when enabled, with zero remote TTS calls.
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] no-underline"
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              Public Dossier
            </Link>
            <Link
              to="/menu"
              className="px-4 py-1.5 bg-[var(--accent-primary)] text-[#0a0b0f] font-semibold no-underline"
            >
              Main Menu
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
