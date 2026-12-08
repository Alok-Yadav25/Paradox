# PARADOX — Technical Architecture

This document details the internal engineering design, deterministic invariants, security boundaries, rendering budgets, audio pipeline, and client persistence model of **PARADOX — The Art of Deception**.

---

## 1. Truth-First Procedural Mystery Pipeline (`frontend/src/game/`)

PARADOX never invents mysteries backwards from disconnected flavor text. Every procedural and campaign case is constructed as an immutable `GroundTruth` structure adhering to `shared/schemas/case.schema.json` (Draft 2020-12) and mirrored in Zod (`frontend/src/game/core/schemas.ts`).

### Deterministic PRNG (`frontend/src/game/core/rng.ts`)
- **Hash & PRNG**: String/numeric seeds pass through 32-bit FNV-1a (`hashSeed`) into `mulberry32`, wrapped by `SeededRng` (`.next()`, `.int()`, `.float()`, `.pick()`, non-mutating Fisher-Yates `.shuffle()`, and `.fork(label)` for independent sub-streams).
- **Daily Challenge Seed**: `getUtcDailySeed(date)` derives `paradox-daily-YYYY-MM-DD` purely from UTC calendar components so all players worldwide receive the identical daily mystery regardless of local timezone.

### Generation Pipeline (`frontend/src/game/generation/`)
`generateMysteryCaseWithReport` executes a 13-stage deterministic pipeline with bounded retries (`MAX_GENERATION_ATTEMPTS = 8`) and a verified baseline fallback (`generateVerifiedFallbackCase`):

```
World (Locations + Annex Unlock DAG)
  -> Characters (Scaled 4..8 suspects by difficulty)
  -> Relationships
  -> Incident & Culprit
  -> Motive & Opportunity (Fixed critical time window)
  -> Canonical Timeline (Strictly monotonic orderIndex & timestamps)
  -> Evidence (Acyclic discoveryCondition DAG + forensic puzzles)
  -> Character Knowledge & Disclosure Rules
  -> Alibis & Testimonies (Intentional culprit contradiction)
  -> Plausible Misdirection (Innocent secrets + isMisleading red herrings)
  -> validateCase()
  -> solveCaseAutomated()
  -> Accept or Retry
```

- **Web Worker Offloading**: `generateCaseAsync()` spawns `mystery.worker.ts` as an ES module worker when `typeof Worker !== 'undefined'`, with a timeout and automatic main-thread fallback in headless/test or strict CSP environments.

---

## 2. KnowledgeGraph Invariants & Automated Solver

### Typed KnowledgeGraph (`frontend/src/game/core/graph.ts`)
- **Nodes (`GraphNodeType`)**: `Character`, `Evidence`, `Location`, `Event`, `Motive`, `Testimony`, `Relationship`, `Deduction`.
- **Edges (`GraphEdgeType`)**: `KNOWS`, `WAS_PRESENT_AT`, `CONTRADICTS`, `SUPPORTS`, `BELONGS_TO`, `RELATED_TO`, `OCCURRED_BEFORE`, `CONFIRMS`, `RULES_OUT`.
- Provides `O(V + E)` BFS `findShortestPath` (supporting directed/undirected traversal, edge-type filters, and `includeHidden: false` for player-safe reasoning), `findContradictions`, `getSupportingEvidence`, and `getSubgraph`.

### Validation & Forward-Chaining Solver (`frontend/src/game/validation/`)
- `validateCase(caseInput)`:
  1. Validates against `CaseSchema` (Zod) without throwing.
  2. Checks duplicate IDs and referential integrity across `culpritId`, `victim`, `incident`, `opportunity`, `locations`, `evidence`, `testimonies`, `proofConditions`, and `knowledgeGraph` edges.
  3. Verifies monotonic `canonicalTimeline` `orderIndex` ordering, prohibits `isMisleading: true` clues inside `proofConditions.requiredEvidenceIds`, and ensures required contradictory testimonies have `isTruthful: false` and supporting contradiction evidence.
- `solveCaseAutomated(caseDef)`:
  - Starts **solely** from `unlockedByDefault: true` locations and iterates fixed-point closure up to 64 passes across:
    1. Location unlock conditions (`requiredEvidenceIds`, `requiredFactIds`)
    2. Evidence discovery conditions (`default`, `unlock`, `inspect`, `forensic`, `testimony`)
    3. Evidence inspection (`inspectableDetails[*].revealsFactIds`) and forensic completion
    4. Reachable character disclosures (`always`, `trust_threshold` within `+40`, `stress_threshold` within `+45`, `evidence_presented`, `contradiction_exposed`)
    5. `decisiveDeductions` unlocking
  - Eliminates disproven suspects and confirms `candidateCulpritIds.length === 1 && candidateCulpritIds[0] === caseDef.culpritId`.
- **Cross-Language Parity**: `backend/app/validators/case_validator.py` enforces Draft 2020-12 schema validation (`shared/schemas/case.schema.json`), DAG cycle detection, reachability, and unique-culprit checks identically on the server.

### 5-Tier Progressive Hints (`frontend/src/game/evidence/evidenceHelpers.ts`)
`computeProgressiveHint(caseDef, progress, tier)` evaluates player progress + `KnowledgeGraph` edges across tiers 1–5 (`General Direction` -> `Character / Location Focus` -> `Evidence Category` -> `Missing Connection` -> `Deduction Assistance`) while ensuring hidden `culpritId` and unrevealed secrets are never leaked.

---

## 3. Character AI State Machine & Dialogue Guardrails

### Client State Machine (`frontend/src/game/characters/characterStateMachine.ts`)
- Models all 9 Section 9 states: `calm`, `cooperative`, `guarded`, `defensive`, `irritated`, `nervous`, `conflicted`, `remorseful`, `refusing`.
- Evaluates utility across 8 interrogation intents (`open_question`, `empathy_rapport`, `timeline_alibi`, `relationship_probe`, `present_evidence`, `challenge_contradiction`, `pressure_confront`, `clarify`), presented evidence relevance, exposed contradictions, repeated-questioning irritation, and case progression ratio.
- Outputs bounded deltas (`trustDelta`, `stressDelta`, `cooperationDelta` in `[-30, 30]`), `EmotionalTone`, `SuggestedExpression`, `AnimationCue`, and allowlist-eligible `DisclosureRule[]`.

### Interchangeable Dialogue Providers (`frontend/src/game/dialogue/`)
- `RuleBasedDialogueProvider`: 100% deterministic offline dialogue generator matching character style, public testimonies, relationship descriptions, innocent-secret explanations, and evidence confrontations.
- `BackendDialogueProvider`: Wraps `ParadoxApiClient.requestDialogue()` (`/api/v1/dialogue/respond`) with strict client-side allowlist double-filtering (`rejected_fact_ids`) and automatic fallback to `RuleBasedDialogueProvider` when offline, timed out, or unconfigured.

### Backend AI Isolation & Resilience (`backend/app/`)
1. **Context Isolation (`backend/app/providers/guardrails.py`)**: `DialogueRequest` rejects unknown fields (`extra="forbid"`). Only sanitized character profile, eligible `permittedFacts` (locked facts filtered before prompt assembly), compressed `interviewSummary`, `playerQuestion`, and `presentedEvidence` reach Groq. `culpritId` and full ground truth are never transmitted.
2. **Prompt Injection & Anti-Hallucination**: Normalizes Unicode (`NFKC`, strips zero-width chars), scans player input and LLM responses for prompt-injection and state-mutation/meta-leak tokens (`culprit`, `ground_truth`, `add_evidence`, `unlock_location`, etc.), requires exact 5-key JSON (`StructuredDialogueOutput`), strips unauthorized `disclosed_fact_ids`, and falls back to `RuleBasedDialogueProvider` on any validation failure.
3. **Free-Tier Resilience (`backend/app/core/resilience.py`, `backend/app/database/`)**:
   - `CircuitBreaker` (`CLOSED` -> `OPEN` after `circuit_breaker_failure_threshold=3` failures -> `HALF_OPEN` after `60.0s` cooldown)
   - `SlidingWindowRateLimiter` (60 req/min default; configurable via `RATE_LIMIT_PER_MINUTE`)
   - `TTLLRUCache` (in-memory, 300s TTL / 256 entries) + SQLite `ResponseCacheRepository`
   - SQLite `QuotaRepository` enforcing global daily (`AI_DAILY_GLOBAL_QUOTA`) and per-session (`AI_SESSION_BUDGET`) caps — fails closed to offline deterministic fallback on exhaustion or DB error, never auto-upgrading paid plans.
   - HTTP security middleware (`backend/app/core/security.py`): strict CORS (`ALLOWED_ORIGINS`), 512 KB body limit (`RequestSizeLimitMiddleware` including chunked bodies), `X-Request-ID` tracing, and secret-redacted structured logging.

---

## 4. 3D Graphics, Camera Ownership & WebGL2 Fallback (`frontend/src/scenes/`, `cinematic/`, `characters/`, `shaders/`)

- **Adaptive Quality Budgets (`frontend/src/scenes/qualityConfig.ts`)**:
  - `low`: DPR `1`, shadows `false`, particles `24`, antialias `false`, postprocessing `false`
  - `medium`: DPR `[1, 1.25]`, shadows `false`, particles `60`, antialias `true`, postprocessing `false`
  - `high`: DPR `[1, 1.75]`, shadows `true`, particles `110`, antialias `true`, postprocessing `!highContrast` (Bloom, Vignette, FilmGrain)
  - `cinematic`: DPR `[1, 2]`, shadows `true`, particles `180`, antialias `true`, postprocessing `!highContrast`
  - When paused, `frameloop` switches from `'always'` to `'demand'`.
- **Animation Ownership (`frontend/src/cinematic/CameraRig.tsx`)**:
  - GSAP exclusively animates camera `position`, `lookAt`, and `fov` during scene/interrogation cuts (`detective_pov`, `suspect_closeup`, `table_evidence`, `wide_shot`).
  - R3F `useFrame` handles subtle idle motion **only** when not transitioning and when `reducedMotion` is `false`.
- **Custom Procedural Shaders (`frontend/src/shaders/`)**:
  - Rain streaks & glass droplets (`rainWindowShader.ts`), atmospheric dust & fog (`dustFogShader.ts`), wet asphalt reflections (`wetAsphaltShader.ts`), flickering warm/fluorescent lamp shader (`flickerLightShader.ts`), and `THREE.CanvasTexture` wood/brass/parchment synthesis (`proceduralTextures.ts`).
- **Accessibility & Fallback (`SceneViewport.tsx`, `SceneFallback2D.tsx`)**:
  - Automatic WebGL2 capability detection falls back seamlessly to `SceneFallback2D` (interactive SVG/Canvas preserving all hotspots, location transitions, and evidence inspection).
  - Keyboard-accessible hotspot navigation (`Tab`/`Enter`) and Observation Highlight mode.

---

## 5. Adaptive Audio Engine (`frontend/src/audio/`)

- **17 Local Procedural WAV Assets (`frontend/public/assets/audio/`)**: 6 seamless music stems, 2 ambient loops (`rain_window.wav`, `fluorescent_hum.wav`), and 9 SFX/stingers synthesized by `scripts/generate_audio_assets.py`.
- **8-State Crossfading (`AdaptiveMusicEngine`)**: Smooth non-abrupt crossfades across `main_menu`, `exploration`, `evidence_discovery`, `interrogation`, `contradiction`, `accusation`, `resolution_success`, and `resolution_failure`.
- **Spatial & Accessible Mixing (`AudioEngine`, `SoundEffects`, `VoiceSynth`)**:
  - `playSpatialSfx` uses Web Audio `PannerNode` with Howler `.pos()` / `.stereo()` fallback.
  - Independent clamped channels (`master`, `music`, `sfx`, `environment`, `voices`), `muted`, `lowStimulation` mode, pause ducking, and player-gesture autoplay arming (`pointerdown`, `keydown`, `touchstart`, `click`).
  - Every SFX/environment/voice cue emits a structured `SubtitleEvent` (`{ id, text, category, durationMs }`) consumed by `SubtitleBanner.tsx`.
  - Optional `VoiceSynth` wraps `window.speechSynthesis` with per-character `voicePitch` and progress callbacks without claiming fake phoneme lip-sync.

---

## 6. Dexie Persistence, Checksums & Migration (`frontend/src/persistence/db.ts`)

- **Database (`ParadoxDatabase`)**: Dexie v1 with `.upgrade()` migration hook managing 5 IndexedDB object stores: `saves`, `completions`, `dailyRecords`, `settings`, and `profile`.
- **Integrity & Recovery**: New schema 1.1 saves write a deterministic `px2-<hash>-<len>` checksum over the complete payload (`computeSaveChecksum`); existing `px1` saves use the legacy verifier. Case definitions, verdicts, accusation drafts, timeline edits, hint budgets, and time limits travel with each checkpoint. The checksum detects accidental corruption; it is not a cryptographic anti-tampering boundary. `loadSaveSlot` and `listValidSaves` isolate tampered or schema-invalid saves (`corrupted: true` / `corruptedIds`) without crashing.
- **Portability & Safety**:
  - `exportArchiveJson` & `importArchiveJson` validate payloads via Zod (`SaveExportBundleSchema`) and enforce a strict **2 MB** (`MAX_EXPORT_IMPORT_BYTES = 2 * 1024 * 1024`) UTF-8 byte ceiling before `JSON.parse`.
  - `QuotaExceededError` maps cleanly to `StorageQuotaError`.
  - `wipeAllLocalSaves` atomically clears all 5 IndexedDB tables inside a read-write transaction.
