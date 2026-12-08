# PARADOX — The Art of Deception

> Every lie leaves a trace.

PARADOX is a single-player neo-noir detective game set in Vesper City. Explore crime scenes, inspect evidence, question suspects, reconstruct timelines, and build a supported accusation. The core mystery runs in your browser; an optional Python API adds guarded AI dialogue and narrative enhancement without deciding the solution.

**Made by [Alok Yadav](https://github.com/Alok-Yadav25)** · **[Play PARADOX](https://paradox-alok-yadav25.onrender.com)** · [Source code](https://github.com/Alok-Yadav25/Paradox) · [How to play](#how-to-play)

![PARADOX Vesper study artwork](frontend/public/assets/images/vesper-study-hero.webp)

## Live deployment

| Component | Live URL | Hosting |
| --- | --- | --- |
| Game frontend | **[Play PARADOX](https://paradox-alok-yadav25.onrender.com)** | [Render Static Sites](https://render.com/docs/static-sites), free static hosting |
| Optional API | [paradox-api-alok-yadav25.onrender.com](https://paradox-api-alok-yadav25.onrender.com/health) | [Render Web Services](https://render.com/docs/free), Free compute plan |
| Player guide | [How to Play & Help](https://paradox-alok-yadav25.onrender.com/help) | Included in the frontend |

Deployed and verified on **8 December 2026** from release commit [`1087b02`](https://github.com/Alok-Yadav25/Paradox/commit/1087b027808824d8db23c8a6522d15da542c508b). Both services are hosted on Render. Desktop/mobile smoke checks passed, public routes and assets load, CORS accepts the game origin, and the backend reports the configured Groq model ready. The API root is not a game page; use `/health` to check it or `/api/v1/capabilities` for feature availability.

The free API can sleep after inactivity; the core game continues with local fallbacks. Hosting configuration is included in [render.yaml](render.yaml). New Git pushes require a manual deployment because automatic service deployment and Blueprint syncing are disabled.

## Contents

- [What you can do](#what-you-can-do)
- [How to play](#how-to-play)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Run locally](#run-locally)
- [Environment variables](#environment-variables)
- [Project structure](#project-structure)
- [Routes and API](#routes-and-api)
- [Development workflow](#development-workflow)
- [Deployment and free-tier limits](#deployment-and-free-tier-limits)
- [Troubleshooting](#troubleshooting)
- [Scope and limitations](#scope-and-limitations)
- [Documentation and credits](#documentation-and-credits)

## What you can do

- **Investigate:** explore procedural 3D locations, collect clues, and inspect objects. A simplified 2D view supports devices without suitable WebGL.
- **Connect evidence:** arrange clues on an interactive evidence board with relationship links and undo/redo, compare alibis on a timeline, and keep a detective journal.
- **Interview suspects:** ask questions, confront statements with collected evidence, and observe changes in suspect behavior.
- **Analyze clues:** use UV scans, fingerprints, ciphers, audio-spectrum analysis, timeline alignment, chemical traces, and document comparison.
- **Choose a mode:** Story Campaign, Cold Cases, Daily Mystery, Infinite Investigation, optional timed investigations, or custom cases in the Sandbox Creator.
- **Save progress:** browser-local save slots preserve the case snapshot, board, timeline, accusation draft, hint usage, timer, and verdict. Settings and profile progress also stay local.
- **Adjust the experience:** five atmosphere presets, graphics quality, text scaling, reduced motion, high contrast, subtitles, and independent audio controls.
- **Get help:** a searchable How to Play & Help section and progress-aware next-step suggestions. Optional progressive hints provide more direct help.
- **Capture a case:** photo mode exports PNG images; case reports can be copied or selected manually when clipboard access is unavailable.

The campaign archive contains Chapters I–VI: The Midnight Caller, The Silent Gallery, Room 407, Echoes of Vesper, The Glass Witness, and The Paradox Protocol. Chapter I is the flagship handcrafted case; later chapters and cold cases use generated scenario packs and the shared investigation tools.

## How to play

1. Open the game, enter the main menu, and choose a case or investigation mode.
2. Read the briefing. Explore the available locations and inspect marked evidence.
3. Interview suspects. Use collected clues to challenge inconsistent accounts.
4. Run relevant forensic checks, connect evidence on the board, and reconstruct the timeline.
5. Build an accusation supported by the case's evidence and deductions, then submit it for a verdict.
6. Save from the investigation menu to continue later. Use **How to Play & Help** at `/help` for controls and tool-specific instructions.

**Your next step** suggests a useful lead without revealing the culprit or consuming a hint. Audio starts after a user interaction because browsers restrict autoplay. Use the on-screen controls on touch devices; modal dialogs support keyboard focus and Escape where appropriate.

## How it works

### Investigation workflow

```mermaid
flowchart LR
    Mode[Choose mode and seed] --> Truth[Construct case truth]
    Truth --> Validate[Validate graph and solvability]
    Validate --> Explore[Explore and collect evidence]
    Explore --> Interview[Interview and confront suspects]
    Interview --> Deduce[Forensics, board, and timeline]
    Deduce --> Accuse[Evaluate supported accusation]
    Accuse --> Results[Verdict and profile progress]
    Explore --> Save[(Local IndexedDB saves)]
    Deduce --> Save
    Save --> Explore
```

**Truth-first generation:** a seeded Mulberry32 random generator builds case facts and evidence relationships. The knowledge graph, validators, and automated forward-chaining solver check the mystery before play. Identical seeds reproduce the generated case under the same generator version. Daily cases use a UTC date-based seed.

**Local game state:** Zustand stores drive the investigation, profile, and settings. Dexie persists saves in IndexedDB. Save integrity checks cover the complete snapshot; compatible older saves remain readable. Saves belong to the browser and origin where you play, not to a cloud account.

**Rendering and audio:** React Three Fiber and Three.js render procedural scenes, lighting, materials, and inspection views. Larger scene features load on demand; the landing page initially uses a local WebP image. Howler.js and Web Audio mix locally generated WAV music, ambience, and effects. Browser speech synthesis provides optional voice output.

**Optional AI:** FastAPI validates input, isolates permitted case context, applies quotas and rate limits, checks cached responses, and calls Groq only when available. Output guardrails reject unauthorized claims. Provider timeouts, quota exhaustion, and connection failures fall back to deterministic responses. The AI does not generate the authoritative culprit or replace the deduction engine.

```mermaid
flowchart TB
    UI[React interface] --> Engine[Deterministic mystery engine]
    UI --> Tools[Investigation tools]
    UI --> Scenes[3D scenes / 2D fallback]
    Engine --> Storage[(Dexie / IndexedDB)]
    Tools --> Storage
    UI -. optional HTTP .-> API[FastAPI]
    API --> Guards[Validation, rate limits, cache, quotas]
    Guards -. permitted context only .-> Groq[Groq]
    Guards --> Fallback[Rule-based fallback]
```

## Tech stack

| Area | Technologies |
| --- | --- |
| App and routing | React 19, TypeScript 5.9, Vite 7, React Router |
| UI and animation | Tailwind CSS 4, CSS custom properties, Motion, GSAP, Lucide |
| 3D graphics | Three.js, React Three Fiber, Drei, postprocessing, GLSL shaders |
| Investigation and state | React Flow (`@xyflow/react`), Zustand, TanStack Query, Zod |
| Local persistence | Dexie and browser IndexedDB |
| Audio and typography | Howler.js, Web Audio, speech synthesis, local Fontsource fonts |
| API and validation | Python 3.12, FastAPI, Uvicorn, Pydantic, JSON Schema |
| Backend persistence and AI | SQLAlchemy, SQLite, HTTPX, Groq SDK |
| Testing | Vitest, Testing Library, fast-check, Playwright, pytest, Hypothesis |
| Code quality | TypeScript project checks, ESLint, Prettier, Ruff |

Exact frontend versions are pinned in [package.json](frontend/package.json) and [package-lock.json](frontend/package-lock.json). Backend dependency ranges are in [requirements.txt](backend/requirements.txt) and [pyproject.toml](backend/pyproject.toml).

## Run locally

### Requirements

- Git and **Node.js 22** with npm.
- **Python 3.12** for the optional backend. Frontend-only play does not require Python or an API key.
- A modern browser. WebGL support improves the 3D experience; a 2D fallback is available.

### Quick start — macOS or Linux

```bash
git clone https://github.com/Alok-Yadav25/Paradox.git
cd Paradox
cp .env.example .env
./scripts/setup.sh
./scripts/dev.sh
```

Open **http://127.0.0.1:5173**. The optional API runs at **http://127.0.0.1:8000**. Press Ctrl+C to stop both services. Apple Silicon works natively; Docker is not required.

For frontend-only play:

```bash
./scripts/setup.sh --offline
./scripts/dev.sh --offline
```

### Manual setup

From the repository root, copy `.env.example` to `.env`, then install the frontend:

```bash
cd frontend
npm ci
npm run dev
```

In a second terminal, from the repository root:

```bash
python3.12 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
cd backend
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

On Windows, use `py -3.12 -m venv backend/.venv`, `backend\.venv\Scripts\python.exe` for pip, and `.venv\Scripts\uvicorn.exe` from `backend/`. Run the frontend in another terminal. The Bash convenience scripts require a Bash environment.

### Production build locally

```bash
# From the repository root
./scripts/build.sh

# Or build without backend requests
./scripts/build.sh --offline

# Preview the build
cd frontend
npm run preview -- --host 127.0.0.1 --port 4173
```

The generated site is in `frontend/dist/`. Serve it over HTTP; opening `index.html` directly with `file://` is not a supported launch method.

## Environment variables

Vite and the backend read the repository-root `.env`. Only `VITE_` variables are exposed to the browser. Restart local services after changing configuration; rebuild the frontend when changing production `VITE_` values.

| Variable | Example/template value | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:8000` | Public API origin; use the HTTPS API URL in production |
| `VITE_OFFLINE_ONLY` | `false` | Set `true` to disable backend requests |
| `GROQ_API_KEY` | Empty | Optional server-only provider credential |
| `GROQ_MODEL` | `openai/gpt-oss-20b` | Provider model; availability depends on the Groq account |
| `ALLOWED_ORIGINS` | Local frontend origins | Comma-separated CORS origins; use the exact deployed frontend origin |
| `PARADOX_ENV` | `development` | Runtime environment label |
| `LOG_LEVEL` | `INFO` | Backend logging level |
| `DATABASE_URL` | `sqlite:///./backend/paradox.db` | Cache and quota storage; relative paths resolve from the repository root |
| `AI_DAILY_GLOBAL_QUOTA` | `200` | Global daily AI request budget |
| `AI_SESSION_BUDGET` | `25` | Per-session AI budget; alias of `AI_SESSION_QUOTA` |
| `RATE_LIMIT_PER_MINUTE` | `30` | Client rate limit; alias of `RATE_LIMIT_REQUESTS_PER_MINUTE` |
| `REQUEST_TIMEOUT_SECONDS` | `12` | Provider timeout setting; alias of `GROQ_TIMEOUT_SECONDS` |

To enable AI, put the key in the backend environment, start the API, and enable **AI Enhancement** in Settings. **Settings → Verify AI Connection** checks credentials and model access without generating dialogue. Leave the key empty for rule-based responses. Never put a provider key in a `VITE_` variable or commit `.env`.

## Project structure

```text
Paradox/
├── frontend/
│   ├── public/
│   │   ├── assets/          # Local hero artwork, GitHub icon, audio, asset notes
│   │   └── case-packs/      # Campaign and cold-case JSON packs
│   ├── src/
│   │   ├── app/            # Landing, menu, archive, play, help, settings pages
│   │   ├── components/     # Shared UI, dialogs, navigation, help, diagnostics
│   │   ├── game/           # Case types, generation, graph, solver, validation
│   │   ├── investigation/  # Board, timeline, forensics, journal, accusation
│   │   ├── scenes/         # Procedural 3D locations and simplified fallback
│   │   ├── characters/     # Portraits, procedural characters, animation
│   │   ├── cinematic/      # Cameras, scene transitions, reconstruction
│   │   ├── shaders/        # Procedural materials and GLSL effects
│   │   ├── audio/          # Adaptive music, ambience, SFX, speech
│   │   ├── stores/         # Game, profile, and settings stores
│   │   ├── persistence/    # IndexedDB schema, saves, integrity checks
│   │   ├── services/       # HTTP client, timeouts, capabilities, fallbacks
│   │   ├── hooks/          # Autosave, shortcuts, audio, accessibility
│   │   ├── styles/         # Design tokens, themes, global and landing CSS
│   │   └── tests/          # Unit, component, and property tests
│   └── tests/e2e/          # Desktop/mobile browser regression tests
├── backend/
│   ├── app/
│   │   ├── api/            # Versioned routes and dependency container
│   │   ├── core/           # Configuration, logging, security, resilience
│   │   ├── providers/      # Groq and rule-based providers, output guardrails
│   │   ├── services/       # Dialogue, narrative, case packs, AI diagnostics
│   │   ├── database/       # SQLAlchemy models, SQLite cache and quotas
│   │   ├── schemas/        # Pydantic request/response contracts
│   │   ├── validators/     # Server-side case validation
│   │   └── data/           # Backend case fixtures
│   └── tests/              # Endpoint, security, resilience, property tests
├── shared/
│   ├── schemas/            # Case, dialogue, save, validation JSON Schemas
│   └── fixtures/           # Reference case used in validation/tests
├── scripts/                # Setup, development, build, test, audio generation
├── docs/                   # Architecture, art direction, verification, benchmarks
├── .env.example            # Safe configuration template
├── render.yaml             # Render infrastructure configuration
├── DEPLOYMENT.md           # Hosting settings and deployment procedure
└── ASSET_LICENSES.md        # Artwork, audio, font, and library provenance
```

Dependencies, virtual environments, `.env`, databases, generated builds, and test artifacts are excluded from Git. Saves are in browser storage, not in this source tree.

## Routes and API

| Frontend route | Purpose |
| --- | --- |
| `/` | Public landing page and interactive introduction |
| `/menu` | Main menu, save access, and mode navigation |
| `/cases` | Campaign, daily, cold-case, and generated investigations |
| `/play` | Active investigation |
| `/sandbox` | Custom case creation, validation, import/export |
| `/profile` | Local progress and statistics |
| `/settings` | Audio, graphics, accessibility, AI diagnostics |
| `/help` | Searchable how-to-play guide and help |
| `/credits` | Creator and asset credits |

| API endpoint | Purpose |
| --- | --- |
| `GET /health` | Service health |
| `GET /api/v1/capabilities` | Features, model, fallback and quota availability |
| `POST /api/v1/ai/check` | Cached credential/model connection check |
| `POST /api/v1/cases/validate` | Validate submitted case data |
| `POST /api/v1/dialogue/respond` | Guarded suspect response with fallback |
| `POST /api/v1/narrative/enhance` | Optional narrative phrasing enhancement |
| `GET /api/v1/case-packs` | List verified case packs |
| `GET /api/v1/case-packs/{case_id}` | Read one verified case pack |

Interactive API documentation is disabled by default. Set `DEBUG=true` on a local backend to enable `/docs`, `/redoc`, and `/openapi.json`.

## Development workflow

1. Edit the relevant frontend or backend module. For contract changes, update `shared/schemas/` and both client/server types.
2. Run local development with `./scripts/dev.sh` and exercise the affected investigation tool or route.
3. Run automated checks, then build the production frontend.
4. Commit source and documentation. Push to GitHub, deploy the intended commit, and verify the live site and API.

```bash
# From repository root: typecheck, formatting, lint, unit tests, backend checks
./scripts/test.sh

# Frontend checks only
./scripts/test.sh --offline

# Production build
./scripts/build.sh

# Browser tests: first install the browser, then run desktop/mobile suites
cd frontend
npx playwright install chromium
npm run test:e2e
```

Playwright normally starts and stops its own local Vite server. To test an existing production preview, use `PARADOX_E2E_BASE_URL=http://127.0.0.1:4173 npm run test:e2e`. For backend checks separately, run `backend/.venv/bin/ruff check backend` and `backend/.venv/bin/pytest backend/tests -v` from the repository root.

The release baseline includes 72 frontend unit/component/property tests, 48 backend tests, and 14 desktop/mobile browser tests. See [verification details](docs/VERIFICATION.md) and [performance measurements](docs/PERFORMANCE.md) for the recorded checks and known warnings.

## Deployment and free-tier limits

The app supports a static frontend and an optional FastAPI backend. The Render configuration defines the production services; [DEPLOYMENT.md](DEPLOYMENT.md) covers build commands, environment settings, routing, and verification. Cloudflare Pages is also compatible with the static build.

- The frontend needs an SPA fallback to `/index.html` so direct visits to `/help`, `/cases`, and other routes work.
- Frontend environment variables are compiled at build time. Set the HTTPS API URL before building an online deployment.
- Render Free web services sleep after inactivity and can take about a minute to wake. The browser falls back to local responses while the optional API is unavailable.
- Render Free local files are ephemeral. SQLite cache and quota records can reset on sleep, restart, or redeploy. Browser saves remain in the player's browser.
- Free services still have account-level usage limits. This project does not require a paid database, disk, or compute plan. Groq has separate provider limits; keep paid usage disabled when a free-only deployment is required.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| API unavailable on a free deployment | Allow the backend to wake; core gameplay continues with local fallbacks |
| AI stays offline | Check server key/model, AI toggle, capabilities, quota, and Settings → Verify AI Connection |
| Browser reports CORS errors | Match `ALLOWED_ORIGINS` to the exact frontend HTTPS origin, without a trailing slash |
| Frontend points to localhost after deployment | Set `VITE_API_BASE_URL` on the hosting service and rebuild |
| Refreshing `/help` or `/play` returns 404 | Configure the host's catch-all SPA rewrite |
| No sound | Interact with the page, check mute/volume, and check browser audio permission |
| Slow or unavailable 3D | Lower quality or use the simplified 2D fallback; check browser graphics support |
| Saves missing on a different URL/device | IndexedDB is isolated per browser and origin; saves do not sync across devices |
| Local commands use the wrong architecture | On Apple Silicon, use native ARM64 Node/Python binaries on your PATH |

## Scope and limitations

- This is a single-player game; accounts, multiplayer, and cloud save synchronization are not implemented.
- The core game does not require an API once its assets are available. An installable PWA/service-worker cache is not implemented, so a hosted first load still needs a connection.
- Offline case facts and solutions exist client-side and can be inspected through developer tools. This is a deliberate trade-off for local single-player play.
- Later campaign entries share generated scenario systems; they are not six independently authored games.
- Characters and environments use procedural geometry, not a finished external character-asset pipeline.
- The lazy-loaded Three.js vendor bundle still produces a size warning. Browser storage and performance depend on the device.

## Documentation and credits

- [Architecture](docs/ARCHITECTURE.md): engine invariants, solver, UI, rendering, persistence, backend.
- [Deployment guide](DEPLOYMENT.md): hosting configuration and release verification.
- [Verification report](docs/VERIFICATION.md): automated checks and browser regression coverage.
- [Performance report](docs/PERFORMANCE.md): bundle and runtime measurements.
- [Art direction](docs/ART_DIRECTION.md): hero artwork and generation prompt.
- [Asset provenance and licenses](ASSET_LICENSES.md): generated artwork, synthesized audio, fonts, GitHub mark, and libraries.

Project code is licensed under the [MIT License](LICENSE). Third-party assets and dependencies retain their respective licenses as documented above.

**Made by Alok Yadav** · [GitHub profile](https://github.com/Alok-Yadav25)
