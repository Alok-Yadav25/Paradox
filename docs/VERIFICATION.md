# PARADOX verification — 7 December 2026

## Executed checks

| Check | Result |
| --- | --- |
| `./scripts/test.sh` | Passed: TypeScript project checks, ESLint, Prettier, frontend tests, Ruff, backend tests |
| Frontend Vitest | 72 tests passed across 8 files |
| Mystery generation | The suite generated and solved 1,000 cases across all four difficulties without validation failures |
| Backend Pytest | 48 tests passed |
| Playwright | 14 tests passed across desktop Chromium and the Pixel 7 mobile viewport |
| `npm run build` | Passed; production assets generated in `frontend/dist` |
| `./scripts/build.sh --offline` | Passed |
| `git diff --check` | Passed |
| Shared save schema | JSON Schema self-validation and a save containing an embedded case and incomplete draft passed |
| Dependency consistency | `npm ls --depth=0` passed; exact dependency pins match the lockfile |
| Shell script syntax | `bash -n` passed for setup, dev, build, and test scripts |

The final frontend/backend verification ran after the last save-schema adjustment. Browser coverage includes the complete Chapter I investigation, evidence inspection, interrogation, board links, timeline, forensics, accusation, save/resume, and restored final verdict. Additional browser tests cover all seven tools fitting the mobile dock, keyboard focus containment, shortcut blocking during dialogs, saved drafts and hints after reload, and PNG export with WebGL disabled. WebGL PNG export was separately verified against a real browser download.

## Corrected behavior

- Accusation drafts and timeline edits survive tool changes and save restoration. Incomplete drafts may contain empty selections and short explanations; final submission retains stricter validation.
- Saves contain the case definition, verdict, timeline, hints, and time limit. A custom save no longer silently regenerates a different mystery when its external pack is unavailable.
- Save integrity checks cover the complete payload. Older `px1` checksums remain supported; legacy resolved checkpoints without verdict data return to the accusation workbench.
- Timed investigations resume from saved elapsed time. The clock pauses while inspecting evidence, managing saves, or using the pause menu, and does not count background-tab time.
- Dialogs manage focus, background interaction, Escape behavior, and focus restoration. Gameplay shortcuts cannot change the investigation underneath a dialog.
- The mobile HUD reserves space for controls and safe areas, keeps every tool available, and scrolls location choices horizontally.
- Decorative menu scenes no longer expose investigation hotspots. Smaller particles and markers reduce clutter; quality settings cap dust counts.
- Photo mode produces a downloadable image and reports unavailable captures accurately. Clipboard failures expose a selectable report instead of claiming success.
- Recovery errors and failed storage wipes are visible. A failed wipe leaves the current investigation intact. Oversized archive files are rejected before reading their contents.
- Route code loads separately, dependency versions are exact, setup uses `npm ci`, and the typecheck script checks the referenced TypeScript projects.

## Remaining scope

This update fixes the verified issues above; it does not complete every expansion in the master specification. Chapter I remains the flagship authored investigation. Later chapters share the generated scenario system and interaction tools. Procedural character geometry is not a finished GLB character/animation asset pipeline. An installable offline PWA, gamepad support, and extended graphics and memory soak tests remain future work. Optional Groq behavior was covered through controlled provider tests, offline fallbacks, and a guarded live request.

The successful build still reports a large Three.js vendor chunk. Unit tests emit jsdom canvas/media limitations and an upstream Three.js CommonJS deprecation warning; browser gameplay tests check for console/page/network errors. Backend tests report an upstream Starlette/httpx deprecation warning.

No deployment, remote infrastructure, repository push, or paid subscription was enabled. One guarded live dialogue request succeeded using the existing server key; metadata checks also verified authentication and model access. The local development server is available at `http://127.0.0.1:5173`.


## API and field guide update

The local Groq key authenticated successfully against the provider’s model catalogue. The previously configured model was unavailable, so `.env`, server defaults and setup documentation now use `openai/gpt-oss-20b`. A live `/api/v1/dialogue/respond` request returned HTTP 200 with `provider=groq`, `fallback_used=false`, one permitted fact, and no guardrail warnings. The browser Settings verification also succeeded. Keys were not displayed or added to source files.

Added searchable How to Play and Help sections, troubleshooting topics, keyboard/touch controls, and progress-aware spoiler-free suggestions. Desktop and Pixel 7 browser tests exercise the guide, deep links, filtering and opening help during a paused investigation. New tests cover missing/rejected credentials, unavailable models, rate limits, metadata caching, database path resolution and session quota identifiers. Existing full-investigation tests still pass.

Final production build passed after the timeout and mobile-search adjustments. TypeScript, ESLint, Prettier, all 71 frontend tests and Ruff also passed. Both help-layout browser tests were repeated after the responsive search adjustment. The existing large Three.js vendor chunk warning remains.


## Premium UI and creator-credit update — 8 December 2026

Redesigned the public hero and landing page around locally bundled original noir artwork, editorial typography, interactive evidence, case-file covers, and restrained brass/teal accents. **Made by Alok Yadav** links to `https://github.com/Alok-Yadav25` in the hero, footer, main menu and Credits. The original hero asset and exact built-in image-generation prompt are documented in [ART_DIRECTION.md](ART_DIRECTION.md) and [ASSET_LICENSES.md](../ASSET_LICENSES.md).

The full regression suite passed: 72 frontend tests, 48 backend tests, and 14 Playwright tests across desktop and mobile. Tests check creator links and their safe external-link attributes, the inspection-first sample deduction, suspect-tab keyboard navigation, mobile-menu Escape behavior, timed-mode launch, save restoration, and a complete investigation. A separate browser check confirmed the optional 3D study initializes with zero page errors. The landing page initially creates no WebGL canvas.

Also corrected invalid evidence events adding phantom progress, blocked uncollected forensic completion events, made the timed landing link select the intended mode, and limited unit-test workers for lower memory use. Existing expansion limitations and the large Three.js vendor warning remain documented above.

Additional responsive checks passed at 320, 390, 768, 1280 and 1920 px, with both 100% and 130% text scaling: zero horizontal overflow and the primary action remained in bounds. The final build, TypeScript check, ESLint, Prettier and whitespace checks passed. The final build completed in 7.94 seconds; the Three.js vendor warning is unchanged.

The same 14 desktop/mobile browser tests were also run against the compiled production preview: all passed in 31.7 seconds. Production resource checks confirm that the landing page requests neither the Three.js vendor nor the evidence-board vendor initially. Their shared Zustand dependency now has a small dedicated state chunk. See [production resource results](benchmarks/landing-premium-2026-12-08.json). Temporary desktop and mobile preview screenshots were removed during project cleanup.

## GitHub release verification — 8 December 2026

Before publication, the full check script passed: TypeScript, Prettier, ESLint, 72 frontend tests, Ruff, and 48 backend tests. All 14 desktop/mobile Playwright tests passed in 38.4 seconds. The production build passed in 8.02 seconds with the existing lazy Three.js bundle warning. The Render configuration passed validation against the current public JSON Schema. Source files and existing Git history were checked for the local credential and common secret patterns; environment files, databases, dependencies, caches, builds, and test artifacts remain excluded.

## Live deployment verification — 8 December 2026

Render deployed release `1087b027808824d8db23c8a6522d15da542c508b` to a free static frontend at <https://paradox-alok-yadav25.onrender.com> and a Free Python API at <https://paradox-api-alok-yadav25.onrender.com>. Both deploy records reached `live`. HTTP checks passed for the landing page, `/help`, `/cases`, hero artwork, GitHub icon, an audio asset, and the case-pack manifest. Security response headers and the public API URL in the lazy-loaded API client bundle were verified.

Desktop and Pixel 7 browser smoke checks confirmed loaded hero artwork, creator profile links, working direct visits to `/help`, `/cases`, and `/menu`, no horizontal overflow on those routes, and zero page errors. The backend health, capabilities, and case-pack endpoints responded successfully. CORS preflight accepted the exact frontend origin. The provider connection check returned `ready` for `openai/gpt-oss-20b` without generating dialogue tokens. A live browser check also confirmed that Settings → Verify AI Connection reaches the deployed API and displays the ready result with zero page errors. Automatic deploys and Blueprint auto-sync remain disabled; documentation updates do not trigger another build.
