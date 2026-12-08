# Asset Licenses & Provenance Manifest (`ASSET_LICENSES.md`)

This document records the provenance, authorship, licensing, attribution obligations, local repository paths, and modifications for every audio, visual, typographical, and 3D asset bundled or synthesized in **PARADOX — The Art of Deception**.

PARADOX operates **100% locally and offline** with zero third-party copyrighted media downloads or runtime CDN asset requests.

---

## 1. Original Local Audio Assets (`frontend/public/assets/audio/`)

All WAV files are deterministically synthesized in pure Python 3.12 standard library DSP (`scripts/generate_audio_assets.py`) exclusively for PARADOX. No external audio samples or third-party recordings are used.

| Asset Name | Source | Creator | License | Attribution Requirements | Local Path | Modifications |
|---|---|---|---|---|---|---|
| `menu_minimal_piano.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/menu_minimal_piano.wav` | Synthesized 16.0s 22.05kHz stereo seamless loop (felt-piano Dm9 progression + warm pad + circular reverb) |
| `exploration_drone.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/exploration_drone.wav` | Synthesized 16.0s 22.05kHz stereo seamless loop (sub-drone + bowed cello harmonic swells) |
| `interrogation_tension.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/interrogation_tension.wav` | Synthesized 12.0s 22.05kHz stereo seamless loop (80 BPM clockwork pulse + muted upright bass) |
| `accusation_escalation.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/accusation_escalation.wav` | Synthesized 12.0s 22.05kHz stereo seamless loop (120 BPM ostinato + restrained cinematic percussion) |
| `resolution_success.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/resolution_success.wav` | Synthesized 16.0s 22.05kHz stereo seamless loop (melancholic-triumphant Picardy cadence) |
| `resolution_failure.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/resolution_failure.wav` | Synthesized 16.0s 22.05kHz stereo seamless loop (unresolved somber minor cadence) |
| `rain_window.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/rain_window.wav` | Synthesized 8.0s 22.05kHz stereo seamless loop (band-filtered pink rain bed + glass droplet taps) |
| `fluorescent_hum.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/fluorescent_hum.wav` | Synthesized 4.0s 22.05kHz mono seamless loop (integer-cycle 60Hz/120Hz/180Hz ballast hum) |
| `distant_thunder.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/distant_thunder.wav` | Synthesized 5.5s 22.05kHz stereo one-shot (multi-envelope rolling sub-bass thunder) |
| `clock_tick.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/clock_tick.wav` | Synthesized 0.28s 44.1kHz mono one-shot (mechanical desk-clock escapement transient) |
| `paper_rustle.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/paper_rustle.wav` | Synthesized 0.55s 44.1kHz mono one-shot (bandpass-filtered two-stage page turn) |
| `door_creak.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/door_creak.wav` | Synthesized 1.35s 44.1kHz mono one-shot (stick-slip hinge oscillation + latch click) |
| `footstep_wood.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/footstep_wood.wav` | Synthesized 0.32s 44.1kHz mono one-shot (hardwood cavity thud + heel/toe scuff) |
| `evidence_discovery.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/evidence_discovery.wav` | Synthesized 2.20s 44.1kHz stereo one-shot (celesta + felt-piano discovery chime) |
| `contradiction_sting.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/contradiction_sting.wav` | Synthesized 2.00s 44.1kHz stereo one-shot (low impact + dissonant minor-second/tritone sting) |
| `ui_hover.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/ui_hover.wav` | Synthesized 0.10s 44.1kHz mono one-shot (soft damped micro-tick) |
| `ui_select.wav` | Original Python DSP synthesis (`scripts/generate_audio_assets.py`) | PARADOX Audio Synthesis Pipeline | CC0 1.0 / MIT | None required (retain notice in repo) | `frontend/public/assets/audio/ui_select.wav` | Synthesized 0.20s 44.1kHz mono one-shot (typewriter detent click + brass harmonic ping) |

---

## 2. Local Typography Assets (`@fontsource/*`)

All typefaces are bundled locally via npm (`@fontsource/*`) and served offline from Vite build assets.

| Asset Name | Source | Creator | License | Attribution Requirements | Local Path | Modifications |
|---|---|---|---|---|---|---|
| Cinzel | `@fontsource/cinzel` v5.3.1 (npm / Fontsource) | The Cinzel Project Authors / Natanael Gama | SIL Open Font License 1.1 (OFL-1.1) | Retain `Copyright 2020 The Cinzel Project Authors` & SIL OFL 1.1 notice in bundled font files | `frontend/node_modules/@fontsource/cinzel` (manifest: `frontend/public/assets/fonts/MANIFEST.md`) | Unmodified WOFF2/CSS weights (`400`, `600`, `700`) imported locally in `frontend/src/styles/index.css` |
| Cormorant Garamond | `@fontsource/cormorant-garamond` v5.3.1 (npm / Fontsource) | The Cormorant Project Authors / Christian Thalmann | SIL Open Font License 1.1 (OFL-1.1) | Retain `Copyright 2015 The Cormorant Project Authors` & SIL OFL 1.1 notice in bundled font files | `frontend/node_modules/@fontsource/cormorant-garamond` (manifest: `frontend/public/assets/fonts/MANIFEST.md`) | Unmodified WOFF2/CSS weights (`400`, `400-italic`, `500`, `600`) imported locally in `frontend/src/styles/index.css` |
| Manrope | `@fontsource/manrope` v5.3.2 (npm / Fontsource) | The Manrope Project Authors / Mikhail Sharanda | SIL Open Font License 1.1 (OFL-1.1) | Retain `Copyright 2019 The Manrope Project Authors` & SIL OFL 1.1 notice in bundled font files | `frontend/node_modules/@fontsource/manrope` (manifest: `frontend/public/assets/fonts/MANIFEST.md`) | Unmodified WOFF2/CSS weights (`400`, `500`, `600`, `700`) imported locally in `frontend/src/styles/index.css` |
| IBM Plex Mono | `@fontsource/ibm-plex-mono` v5.3.2 (npm / Fontsource) | IBM Corp. / Mike Abbink & Bold Monday | SIL Open Font License 1.1 (OFL-1.1) | Retain `Copyright 2017 IBM Corp.` & SIL OFL 1.1 notice in bundled font files | `frontend/node_modules/@fontsource/ibm-plex-mono` (manifest: `frontend/public/assets/fonts/MANIFEST.md`) | Unmodified WOFF2/CSS weights (`400`, `500`, `600`) imported locally in `frontend/src/styles/index.css` |

---

## 3. Procedural Textures & Shaders

All surface textures, paper fibers, rain window effects, and atmospheric shaders are generated procedurally at runtime via HTML5 Canvas2D / WebGL / GLSL.

| Asset Name | Source | Creator | License | Attribution Requirements | Local Path | Modifications |
|---|---|---|---|---|---|---|
| Walnut Wood & Hardwood Floor Procedural Textures | Runtime Canvas2D / `THREE.CanvasTexture` synthesis | PARADOX Graphics Pipeline | MIT / CC0 1.0 | None required (retain repo license) | `frontend/src/scenes/` (manifest: `frontend/public/assets/textures/MANIFEST.md`) | Generated procedurally per material roughness/diffuse slot |
| Brushed Brass & Aged Metal Micro-Scratch Maps | Runtime Canvas2D procedural noise | PARADOX Graphics Pipeline | MIT / CC0 1.0 | None required (retain repo license) | `frontend/src/scenes/` (manifest: `frontend/public/assets/textures/MANIFEST.md`) | Generated procedurally for desk lamp, clock trim, and magnifier |
| Dossier Paper & Parchment Grain Maps | Runtime Canvas2D procedural fiber synthesis | PARADOX Graphics Pipeline | MIT / CC0 1.0 | None required (retain repo license) | `frontend/src/scenes/` (manifest: `frontend/public/assets/textures/MANIFEST.md`) | Tinted to PARADOX palette (`#E9E3D8`, `#D7BE91`) |
| Rain-Streaked Window Glass & Fog Dust Shaders | Custom GLSL / Three.js `ShaderMaterial` & sprites | PARADOX Graphics Pipeline | MIT / CC0 1.0 | None required (retain repo license) | `frontend/src/scenes/` (manifest: `frontend/public/assets/textures/MANIFEST.md`) | Custom procedural fragment/sprite shaders with low-stimulation toggle support |

---

## 4. Procedural 3D Geometry & Environment Presets

All 3D meshes, character silhouettes, and lighting environments are constructed programmatically using Three.js primitives and React Three Fiber lighting rigs.

| Asset Name | Source | Creator | License | Attribution Requirements | Local Path | Modifications |
|---|---|---|---|---|---|---|
| Detective Office & Interrogation Room Architecture | Procedural Three.js geometry (`BoxGeometry`, `PlaneGeometry`, etc.) | PARADOX Scene Pipeline | MIT / CC0 1.0 | None required (retain repo license) | `frontend/src/scenes/` (manifest: `frontend/public/assets/models/MANIFEST.md`) | Constructed at runtime; spatial audio coordinates aligned to clock, window, lamp, and door |
| Investigation Desk Props (Clock, Lamp, Dossiers, Magnifier) | Procedural Three.js primitives (`CylinderGeometry`, `LatheGeometry`, etc.) | PARADOX Scene Pipeline | MIT / CC0 1.0 | None required (retain repo license) | `frontend/src/scenes/` (manifest: `frontend/public/assets/models/MANIFEST.md`) | Constructed at runtime with interactive inspection anchors |
| Stylized Noir Character Silhouettes | Procedural articulated Three.js geometry | PARADOX Scene Pipeline | MIT / CC0 1.0 | None required (retain repo license) | `frontend/src/scenes/` (manifest: `frontend/public/assets/models/MANIFEST.md`) | Subtle posture/head motion driven by emotional state & `VoiceSynth` progress events (no phoneme lip-sync) |
| Noir Lighting & Atmosphere Rigs (5 Presets) | Procedural Three.js lights, fog, and `PMREMGenerator` / postprocessing | PARADOX Scene Pipeline | MIT / CC0 1.0 | None required (retain repo license) | `frontend/src/scenes/` & `frontend/src/styles/themes.css` (manifest: `frontend/public/assets/environments/MANIFEST.md`) | Supports Midnight Noir, Crimson Incident, Winter Silence, Archive, and High Contrast |

---

## 5. Audio Runtime & UI Iconography Dependencies

| Asset Name | Source | Creator | License | Attribution Requirements | Local Path | Modifications |
|---|---|---|---|---|---|---|
| Lucide Icons (`lucide-react`) | `lucide-react` v1.88.0 (npm) | Lucide Contributors | ISC License | Retain copyright/ISC license notice in bundled dependencies | `frontend/node_modules/lucide-react` | Unmodified vector UI icons |
| Howler.js (`howler`, `@types/howler`) | `howler` v2.2.4 / `@types/howler` v2.2.13 (npm) | James Simpson (GoldFire Studios) | MIT License | Retain MIT copyright notice in bundled dependencies | `frontend/node_modules/howler` | Wrapped by `frontend/src/audio/` adaptive state machine & spatial helper |
| Optional Browser Speech (`window.speechSynthesis`) | Local OS / Browser Web Speech API | End-user browser / OS speech engine | Platform built-in | None (runtime optional; degrades cleanly when unavailable) | `frontend/src/audio/VoiceSynth.ts` | Optional pitch/rate voice synthesis wrapper with zero external audio fetch |

## Original cinematic landing artwork

| Asset | Source / creator | Usage basis | Local path | Modifications |
| --- | --- | --- | --- | --- |
| Vesper study hero | Original artwork generated for PARADOX using the built-in OpenAI image-generation tool | Generated project artwork; provider terms apply. No third-party stock asset or public-domain license is claimed. | `frontend/public/assets/images/vesper-study-hero.webp` | Inspected original PNG; encoded with cwebp at quality 84, 1672 × 941, 140,348 bytes. |

The exact prompt and art direction are recorded in [docs/ART_DIRECTION.md](docs/ART_DIRECTION.md). The asset is bundled locally and is decorative: it does not establish playable evidence or case facts. The landing clock diagram, brand monogram and favicon are original code-native SVG/CSS elements. UI icons continue to use the existing Lucide license attribution above.

Project creator credit: **Made by Alok Yadav** — <https://github.com/Alok-Yadav25>.


## GitHub profile mark

- Asset: `frontend/public/assets/icons/github-mark.svg`.
- Source: GitHub’s official favicon SVG, <https://github.githubassets.com/favicons/favicon.svg>.
- Attribution: GitHub, Inc.; GitHub trademarks remain their owners’ property. Used as a profile link in accordance with the [brand toolkit’s social-button guidance](https://brand.github.com/foundations/logo).
- Display: original vector shape, rendered in the permitted white monochrome treatment on the dark interface. No runtime hotlink or third-party request is required to show the logo.
