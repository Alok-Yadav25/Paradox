# PARADOX — Performance & Benchmark Report

## Latest verified measurements — 7 December 2026 UI and reliability update

These measurements apply to this update. The detailed tables further below are retained as historical measurements of the previous build and were not all repeated.

- Production build: `npm run build` completed successfully in **13.60 seconds** in the final run, while other verification checks were running.
- Main application chunk: **278.68 kB raw / 85.20 kB gzip**, down from the previous report's 748.34 kB raw. This is a reduction in the main chunk, not a claim about total page transfer or startup time.
- All eight routes now load through dynamic imports. The 3D canvas and evidence inspector retain separate loading boundaries.
- The Three.js vendor chunk still exceeds the 900 kB build warning threshold (~1,066 kB raw). It is a known optimization opportunity; the build succeeds.

Runtime sampling used the production preview on localhost, Chromium **159.0.8154.6**, and **ANGLE Metal on Apple M1**. Desktop emulation used 1280 × 720 at DPR 2; mobile used Playwright's Pixel 7 profile. Each sample followed 30 warmup animation frames and measured 120 `requestAnimationFrame` intervals in Vance's Study.

| Viewport | Quality | Average rAF FPS | p95 rAF interval | Canvas pixels | Used JS heap |
| --- | --- | ---: | ---: | --- | ---: |
| Desktop | High | 60.1 | 16.8 ms | 1439 × 654 | 22.24 MB |
| Desktop | Low | 60.1 | 16.8 ms | 822 × 374 | 25.54 MB |
| Mobile | High | 60.1 | 16.7 ms | 664 × 525 | 21.25 MB |
| Mobile | Low | 60 | 16.7 ms | 379 × 300 | 28.07 MB |

All four samples reported zero page errors. rAF cadence measures browser animation scheduling; these short samples do not establish sustained GPU performance, long-session memory stability, or real-phone performance. Heap values vary with garbage collection and do not show a memory-saving trend. Updated resource-disposal instrumentation and long-session profiling were not performed.

Photo capture was also exercised in both rendering modes. WebGL produced a valid **822 × 374 PNG (100,632 bytes)**. Desktop and mobile browser tests validated PNG signatures and nonempty output in the 2D fallback.

Raw data: [runtime samples](benchmarks/runtime-2026-12-07.json), [final build chunk sizes](benchmarks/bundle-2026-12-07.json). Functional checks are recorded in [VERIFICATION.md](VERIFICATION.md).

---

> Empirical production build metrics, browser startup timings, WebGL2 resource lifecycle telemetry, and adaptive quality preset benchmarks for **PARADOX — The Art of Deception**.

---

## 1. Test Environment & Methodology

All runtime measurements were captured against the production Vite bundle (`cd frontend && npx vite build`) served over HTTP via `npx vite preview --host 127.0.0.1 --port 4173` and driven automatically with Playwright Chromium (`159.0.8154.6`):

| Parameter | Measured Configuration |
| :--- | :--- |
| **Host OS & Silicon** | macOS `27.2` (Build `26B123`), `Apple M1` (8-core ARM64, 8 GB RAM) |
| **Browser Engine** | Playwright Chromium `159.0.8154.6` (`darwin/arm64`) with `--enable-precise-memory-info` |
| **WebGL2 Backend** | `ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)` (`--use-gl=angle --use-angle=metal`) |
| **Desktop Viewport** | `1280 × 720` (`deviceScaleFactor: 2` Retina emulation) |
| **Mobile Viewport** | `Pixel 7` (`412 × 839`, `deviceScaleFactor: 2.625`) |
| **Build Tooling** | Vite `v7.3.8` (`3,520` transformed modules, built in `9.58 s`) |
| **Console / Runtime Errors** | `0` console errors, `0` page errors, `0` failed requests |

---

## 2. Production Bundle Size Breakdown (`frontend/dist/`)

Code splitting in [vite.config.ts](../frontend/vite.config.ts) isolates heavy runtime subsystems (`three-vendor`, `flow-vendor`, `motion-vendor`, `audio-vendor`, `react-vendor`, `mystery.worker`, and lazy R3F scene/inspector canvases) from the core router shell.

### Asset Category Summary (`176` total files)

| Category | File Count | Raw Size (SI `kB`) | Raw Size (`MiB`) | Gzip Size (SI `kB`) |
| :--- | ---: | ---: | ---: | ---: |
| **Audio Assets (`.wav`)** | 17 | `10,117.29 kB` | `9.65 MiB` | *uncompressed PCM* |
| **JavaScript Chunks (`.js`)** | 12 | `2,762.95 kB` | `2.63 MiB` | `810.09 kB` |
| **Bundled Typefaces (`.woff`/`.woff2`)** | 128 | `1,557.57 kB` | `1.49 MiB` | *pre-compressed* |
| **Story Case Packs (`.json`)** | 9 | `316.57 kB` | `0.30 MiB` | `61.04 kB` |
| **Stylesheets (`.css`)** | 2 | `111.49 kB` | `0.11 MiB` | `29.55 kB` |
| **HTML & Manifests** | 8 | `9.32 kB` | `0.01 MiB` | `0.47 kB` |
| **Total `dist/` Output** | **176** | **`14,875.20 kB`** | **`14.19 MiB`** | — |

### Emitted JS / CSS / HTML Chunks (`npx vite build`)

| Output Artifact | Raw Size (SI `kB`) | Gzip Size (SI `kB`) | Loading Strategy |
| :--- | ---: | ---: | :--- |
| `dist/assets/three-vendor-*.js` | `1,065.68 kB` | `293.49 kB` | Lazy (`SceneViewport`, `EvidenceInspector3D`, `ReconstructionStage3D`) |
| `dist/assets/index-*.js` | `748.34 kB` | `208.59 kB` | Core application shell, Zustand stores, mystery engine, UI panels |
| `dist/assets/react-vendor-*.js` | `261.82 kB` | `83.35 kB` | Initial shell (`react`, `react-dom`, `react-router-dom`) |
| `dist/assets/flow-vendor-*.js` | `247.92 kB` | `85.97 kB` | Evidence Board graph (`@xyflow/react`) |
| `dist/assets/motion-vendor-*.js` | `220.23 kB` | `80.05 kB` | Declarative UI & modal motion (`motion`) |
| `dist/assets/mystery.worker-*.js` | `138.16 kB` | — | Dedicated Web Worker for procedural generation |
| `dist/assets/index-*.css` | `96.37 kB` | `26.98 kB` | Tailwind CSS v4 + noir design tokens |
| `dist/assets/audio-vendor-*.js` | `36.14 kB` | `9.76 kB` | Tone.js adaptive audio runtime |
| `dist/assets/SceneCanvasRuntime-*.js` | `24.56 kB` | `5.76 kB` | Lazy R3F crime scene canvas + postprocessing |
| `dist/assets/flow-vendor-*.css` | `15.12 kB` | `2.75 kB` | React Flow styles |
| `dist/assets/CameraRig-*.js` | `12.09 kB` | `3.27 kB` | Lazy cinematic camera controller |
| `dist/assets/EvidenceInspectorCanvas-*.js` | `5.66 kB` | `1.70 kB` | Lazy 3D evidence inspection modal canvas |
| `dist/assets/ReconstructionStage3D-*.js` | `1.82 kB` | `0.97 kB` | Lazy conclusion reconstruction stage |
| `dist/index.html` | `1.09 kB` | `0.47 kB` | Entry HTML document |
| `dist/assets/WebGLResourceDisposer-*.js` | `0.54 kB` | `0.33 kB` | Shared R3F geometry/material/renderer disposer |

> [!NOTE]
> `three-vendor-*.js` exceeds Vite's `chunkSizeWarningLimit: 900` (`1,065.68 kB` raw / `293.49 kB` gzip) because it bundles `three`, `@react-three/fiber`, `@react-three/drei`, `three-stdlib`, and `postprocessing` together into one lazy vendor chunk.

---

## 3. Cold Startup & Case Entry Latency

Measured in fresh incognito desktop contexts (`1280 × 720`, DPR `2`) via the browser Performance Navigation, Paint, and Resource Timing APIs:

| Route / Flow | DOMContentLoaded | Load Event | First Paint | FCP | Resources | Transferred | Decoded | Wall Ready | JS Heap |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` (Landing + 3D Hero Desk) | `203.9 ms` | `203.9 ms` | `104.0 ms` | `372.0 ms` | `19` | `931.4 kB` | `2,854.0 kB` | `1,022.3 ms` | `14.21 MB` |
| `/menu` (Main Menu + Audio Stems) | `373.1 ms` | `373.2 ms` | `64.0 ms` | `504.0 ms` | `20` | `3,196.3 kB` | `5,118.6 kB` | `836.5 ms` | `11.71 MB` |
| `/cases` (Case Archive) | `138.0 ms` | `138.0 ms` | `28.0 ms` | `212.0 ms` | `14` | `890.8 kB` | `2,787.3 kB` | `225.4 ms` | `11.17 MB` |

**Resource transfer composition:**
- **Landing `/`:** `9` JS files (`773.6 kB`), `2` CSS files (`30.4 kB`), `8` WOFF2 font subsets (`127.6 kB`), **`0` `.wav` files**.
- **Case Archive `/cases`:** `6` JS files (`763.1 kB`), `2` CSS files (`30.4 kB`), `6` WOFF2 font subsets (`97.5 kB`), **`0` `.wav` files** — deferring 3D and audio payloads until gameplay starts.
- **Main Menu `/menu`:** `9` JS files (`773.6 kB`), `2` CSS files (`30.4 kB`), `6` WOFF2 subsets (`98.2 kB`), and `3` `.wav` adaptive music/ambience stems (`2,294.1 kB`) triggered by `useAudioSync`.
- **Landing CTA to Active 3D Crime Scene:**
  - Click `Begin Investigation` to `/play` Case Briefing dialog visible: **`1,129.8 ms`**
  - Click `Enter Crime Scene` to `mansion_study` `<canvas>` visible + 2 animation frames settled: **`311.1 ms`**

---

## 4. Scene Switching & Investigation Suite Tab Latencies

Measured inside an active Chapter I session on Desktop (`high` quality):

### 3D Location Transitions

| Transition | Measured Duration | Notes |
| :--- | ---: | :--- |
| `Vance's Study` -> `Horology Workshop` | `138.4 ms` | In-canvas scene swap (`mansion_study` -> `city_location`) |
| `Horology Workshop` -> `Rain-Swept Conservatory` | `71.9 ms` | Reuses mounted `CityLocationScene3D` layout & context |
| `Rain-Swept Conservatory` -> `Vance's Study` | `1,016.9 ms` | Includes `SceneTransitionOverlay` doorway transition (`480 ms`) + `MansionStudyScene3D` shader/geometry setup |

### Investigation Dock Tab Switching

| Tab Transition | Measured Latency | Component Mounted |
| :--- | ---: | :--- |
| `Explore` -> `Interrogate` | `964.3 ms` | Unmounts `SceneCanvasRuntime` + mounts `InterrogationPanel` |
| `Interrogate` -> `Evidence Board` | `95.3 ms` | `EvidenceBoard` (`@xyflow/react`) |
| `Evidence Board` -> `Timeline` | `100.0 ms` | `TimelineReconstructor` |
| `Timeline` -> `Forensic Lab` | `66.6 ms` | `ForensicLab` |
| `Forensic Lab` -> `Journal` | `83.2 ms` | `DetectiveJournal` |
| `Journal` -> `Accuse` | `66.7 ms` | `AccusationWorkbench` |
| `Accuse` -> `Explore` (`3D Remount`) | `66.5 ms` | Re-mounts `SceneCanvasRuntime` WebGL2 canvas |

---

## 5. WebGL2 Resource Disposal Verification

`WebGLResourceDisposer` (`src/scenes/WebGLResourceDisposer.tsx`) is mounted inside every R3F `<Canvas>` (`SceneCanvasRuntime`, `EvidenceInspectorCanvas`, and `ReconstructionStage3D`) to traverse Three.js scenes on unmount and call `geometry.dispose()`, `material.dispose()`, texture disposal, and `gl.dispose()`.

Wrapping `WebGL2RenderingContext.prototype` (`create*` / `delete*`) and `HTMLCanvasElement.prototype.getContext` (`WEBGL_lose_context`) across a full multi-scene gameplay sequence produced the following cumulative counts:

| Checkpoint | Contexts (Created / Lost) | Buffers (Created / Deleted / Live) | VAOs (Created / Deleted / Live) | Shaders (Live) | Renderbuffers (Live) | Textures (Live) | Framebuffers (Live) | Programs (Live) |
| :--- | :---: | :---: | :---: | ---: | ---: | ---: | ---: | ---: |
| **1. `MansionStudy` Active** | `4 / 3` | `433 / 240 / 193` | `167 / 91 / 76` | `0` (`62/62`) | `1` (`2/1`) | `33` | `30` | `25` |
| **2. After 2 Inspector Modals** | `8 / 7` | `497 / 304 / 193` | `185 / 109 / 76` | `0` (`86/86`) | `1` (`4/3`) | `41` | `36` | `29` |
| **3. After Workshop + Conservatory + 3rd Modal** | `10 / 9` | `861 / 668 / 193` | `315 / 239 / 76` | `0` (`146/146`) | `1` (`5/4`) | `46` | `39` | `31` |
| **4. Switch `Explore` -> `Interrogate` (Unmount)** | **`10 / 10`** | **`870 / 870 / 0`** | **`318 / 318 / 0`** | **`0` (`152/152`)** | **`0` (`5/5`)** | `20` | `15` | `27` |
| **5. Switch `Interrogate` -> `Explore` (Remount)** | `12 / 11` | `1063 / 870 / 193` | `394 / 318 / 76` | `0` (`180/180`) | `1` (`6/5`) | `49` | `42` | `41` |
| **6. Second Unmount (`Explore` -> `Interrogate`)** | **`12 / 12`** | **`1063 / 1063 / 0`** | **`394 / 394 / 0`** | **`0` (`180/180`)** | **`0` (`6/6`)** | `24` | `18` | `37` |

**Key findings:**
- **Zero geometry/VAO leak across modals and locations:** Opening and closing 3 distinct `EvidenceInspector3D` modals plus switching across 3 crime scene locations held active WebGL buffers at an identical **`193` live** and VAOs at **`76` live**.
- **100% deterministic unmount teardown on tab switch:** Unmounting `SceneCanvasRuntime` when switching `Explore` -> `Interrogate` deleted **`100%` of buffers (`1,063 / 1,063`), `100%` of VAOs (`394 / 394`), `100%` of shaders (`180 / 180`), `100%` of renderbuffers (`6 / 6`), and forced context loss on `12 / 12` created WebGL2 contexts**.
- Note: The remaining `deleteTexture` (`24`), `deleteFramebuffer` (`18`), and `deleteProgram` (`37`) JS call deltas belong to internal `EffectComposer` postprocessing render targets and Three.js renderer program caches, which are released at the GPU driver level when R3F triggers `WEBGL_lose_context.loseContext()` (`12 / 12` lost). Switching `Interrogate` -> `Explore` also disposes 2D HTML labels cleanly via `ProjectedHtml` (`queueMicrotask(() => root.unmount())`) with zero React 19 synchronous-unmount errors.

---

## 6. Quality Modes, FPS & Memory Benchmarks

Sampled across `151` steady-state `requestAnimationFrame` frames (~`2.5 s` window inside `Vance's Study`, Chromium 60 Hz display sync) after selecting each preset in `/settings`:

### Adaptive Preset Matrix (`src/scenes/qualityConfig.ts`)

| Preset | DPR Cap | Realtime Shadows | Postprocessing (`Bloom`, `Noise`, `Vignette`) | Atmospheric Particles | Antialias |
| :--- | :--- | :---: | :---: | ---: | :---: |
| **Cinematic** | `[1, 2]` | Enabled | Enabled (disabled if High Contrast) | `180` | Enabled |
| **High** *(default)* | `[1, 1.75]` | Enabled | Enabled (disabled if High Contrast) | `110` | Enabled |
| **Medium** | `[1, 1.25]` | Disabled | Disabled | `60` | Enabled |
| **Low** | `1` | Disabled | Disabled | `24` | Disabled |

### Retina Desktop (`1280 × 720`, `deviceScaleFactor: 2`, `823 × 374` Viewport Canvas)

| Mode | Avg FPS | Min FPS | p50 Frame | p95 Frame | Backing Resolution | Effective DPR | Pixel Fill vs Cinematic | Used JS Heap | Total JS Heap |
| :--- | ---: | ---: | ---: | ---: | :---: | ---: | ---: | ---: | ---: |
| **Cinematic** | `60.4 fps` | `59.5 fps` | `16.70 ms` | `16.70 ms` | `1645 × 748` | `2.00` | `100%` (`1.23 MP`) | `19.48 MB` | `35.31 MB` |
| **High** | `60.1 fps` | `59.5 fps` | `16.70 ms` | `16.70 ms` | `1439 × 654` | `1.75` | `76%` (`0.94 MP`) | `17.36 MB` | `36.30 MB` |
| **Medium** | `60.1 fps` | `59.5 fps` | `16.70 ms` | `16.70 ms` | `1028 × 467` | `1.25` | `39%` (`0.48 MP`) | `22.50 MB` | `37.07 MB` |
| **Low** | `60.1 fps` | `59.5 fps` | `16.70 ms` | `16.70 ms` | `822 × 374` | `1.00` | **`25%`** (`0.31 MP`) | `22.37 MB` | `36.32 MB` |
| **Low + Reduced Motion** | `60.1 fps` | `59.5 fps` | `16.70 ms` | `16.80 ms` | `822 × 374` | `1.00` | **`25%`** (`0.31 MP`) | `22.28 MB` | `37.07 MB` |

### Mobile (`Pixel 7`: `412 × 839`, `deviceScaleFactor: 2.625`, `380 × 283` Viewport Canvas)

| Mode | Avg FPS | Min FPS | p50 Frame | p95 Frame | Backing Resolution | Effective DPR | Pixel Fill vs High | Used JS Heap | Total JS Heap |
| :--- | ---: | ---: | ---: | ---: | :---: | ---: | ---: | ---: | ---: |
| **High** | `60.1 fps` | `59.5 fps` | `16.70 ms` | `16.70 ms` | `664 × 495` | `1.75` | `100%` (`0.33 MP`) | `26.69 MB` | `38.07 MB` |
| **Low** | `60.0 fps` | `59.5 fps` | `16.70 ms` | `16.80 ms` | `379 × 283` | `1.00` | **`33%`** (`0.11 MP`) | `22.55 MB` | `36.57 MB` |
| **Low + Reduced Motion** | `60.1 fps` | `59.5 fps` | `16.70 ms` | `16.70 ms` | `379 × 283` | `1.00` | **`33%`** (`0.11 MP`) | `22.44 MB` | `37.07 MB` |

**Low / Reduced Quality observations:**
- **Fill-rate & shader workload:** Switching from `Cinematic` / `High` to `Low` cuts fragment pixel load by **75%** on Retina desktop (`1.23 MP` -> `0.31 MP`) and **67%** on mobile (`0.33 MP` -> `0.11 MP`), disables shadow-map passes and multi-pass `EffectComposer` postprocessing, turns off MSAA, and drops atmospheric dust/rain particles by `87%` vs Cinematic (`180` -> `24`).
- **Mobile memory savings:** On `Pixel 7`, switching from `High` to `Low` / `Low + Reduced Motion` lowered active JS heap usage from **`26.69 MB` to `22.44 MB`** (`-15.9%`).
- **Reduced Motion & Pause throttling:** `reducedMotion` disables camera sway/oscillation, hotspot pulse animations, and OrbitControls damping (`CameraRig`, `SceneHotspotMarker3D`, `EvidenceInspectorCanvas`); modal and pause overlays (`PauseMenuModal`, `SaveSlotModal`, `CaseBriefingModal`, `EvidenceInspector3D`) also set `paused={true}`, switching `<Canvas frameloop>` from `'always'` to `'demand'` so GPU redraws pause while overlays are open.

---

## 7. Optimization Notes & Future Headroom

1. **Further `three-vendor` Splitting:** `three-vendor-*.js` (`1,065.68 kB` raw / `293.49 kB` gzip) can be separated into `three-core` (`three`, `three-stdlib`) and `three-react` (`@react-three/fiber`, `@react-three/drei`, `postprocessing`) if strict `< 900 kB` raw chunk sizes per file are desired without adjusting `chunkSizeWarningLimit`.
2. **Compressed Web Audio Delivery:** The 17 synthesized WAV stems (`10,117.29 kB` uncompressed PCM) account for `68.0%` of total `dist/` bytes. Adding Opus/Vorbis (`.webm`/`.ogg`) or M4A sources with WAV fallback could reduce audio transfer size on `/menu` and `/play` by ~`80–90%`.
3. **Explicit `EffectComposer` Teardown:** Disposing `EffectComposer` passes alongside `WebGLResourceDisposer` would bring JS-level `deleteTexture` and `deleteFramebuffer` counters closer to `100%` prior to `WEBGL_lose_context`.

## API and Help follow-up

The follow-up production build with the field guide and connection diagnostics completed in 10.14 seconds. Its main chunk is 278.98 kB raw / 85.64 kB gzip. The existing Three.js vendor chunk size warning remains. The previous scene timing samples above were not repeated for these help and API changes.

## Premium landing update — 8 December 2026

The art-led landing page initially creates no WebGL canvas. The original 1672 × 941 hero is a 140,348-byte WebP; selecting the 3D study loads the existing scene runtime on demand. The final build completed in 7.94 seconds, with a 279.06 kB main chunk (85.68 kB gzip). No new FPS or memory-soak measurements are claimed for this redesign. Responsive bounds passed at five widths from 320 to 1920 px and at 100%/130% text scaling. The existing Three.js size warning remains.

A final dependency split isolates Zustand into `state-vendor`, removing accidental initial preloads of the Three.js and evidence-board vendors. Verified in a fresh production browser context: zero initial canvases, no `three-vendor` or `flow-vendor` request, decoded local hero artwork, and no page errors. The build completed in 11.36 seconds; the main chunk is 278.98 kB raw / 85.69 kB gzip. The large Three.js vendor remains an on-demand optimization opportunity.
