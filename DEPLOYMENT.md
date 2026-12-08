# Deploying PARADOX

PARADOX uses a static React/Vite frontend and an optional FastAPI backend. The root [render.yaml](render.yaml) defines a free static site and a `plan: free` Python web service. No paid database or persistent disk is required.

The repository is [Alok-Yadav25/Paradox](https://github.com/Alok-Yadav25/Paradox). The first deployment was verified on 8 December 2026:

- **Frontend:** https://paradox-alok-yadav25.onrender.com — Render Static Site.
- **API:** https://paradox-api-alok-yadav25.onrender.com — Render Free Python Web Service.
- **API health:** https://paradox-api-alok-yadav25.onrender.com/health.
- **Blueprint:** https://dashboard.render.com/blueprint/exs-dcbp49jrjlhs73c8d6m0.

The live services run release commit `1087b027808824d8db23c8a6522d15da542c508b`. Subsequent documentation-only commits do not change that running release. Public links are also listed in the [README](README.md#live-deployment).

## Render configuration

| Setting | Frontend | Backend |
| --- | --- | --- |
| Name | `paradox-alok-yadav25` | `paradox-api-alok-yadav25` |
| Service | Static site | Free Python web service |
| Branch | `main` | `main` |
| Repository root directory | Repository root | Repository root |
| Build | `cd frontend && npm ci && npm run build` | `pip install -r backend/requirements.txt` |
| Publish/start | Publish `frontend/dist` | `uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port $PORT` |
| Runtime | Node.js 22 during build | Python 3.12 |
| Health | HTTP checks on public routes | `/health` |

Both builds use the repository root so the backend can access `shared/` contracts and frontend case packs. Automatic service deploys and automatic Blueprint syncs are disabled for the initial release; subsequent deployments are deliberate manual actions.

### Environment and security

- `VITE_API_BASE_URL` references the backend's `RENDER_EXTERNAL_URL` through the Blueprint. `VITE_OFFLINE_ONLY=false` enables optional API access.
- `GROQ_API_KEY` is a backend-only, manually supplied secret. It is never committed or placed in frontend variables.
- `ALLOWED_ORIGINS` must match the actual frontend origin. Update it if Render assigns a different hostname or you add a custom domain.
- The backend uses a SQLite cache/quota database inside `backend/app/database/`.
- The Blueprint includes the SPA rewrite `/* → /index.html`, security headers, and asset caching rules. Render does not automatically apply Cloudflare-style `_headers` and `_redirects` files; equivalent Render rules are defined explicitly.

## Release procedure

1. Run `./scripts/test.sh`, `./scripts/build.sh`, and the browser suite from `frontend/` with `npm run test:e2e`.
2. Check that `.env`, databases, dependencies, builds, test reports, and caches remain ignored. Scan the files being published for secrets.
3. Commit and push the intended revision to GitHub. Preserve existing repository history.
4. Validate `render.yaml` against Render's current schema and, when available, `render blueprints validate render.yaml`.
5. Create/plan the Blueprint in the intended workspace. Inspect proposed resources and confirm the backend is on the free compute plan.
6. Apply the reviewed plan, supply the backend secret, and monitor both deployments until they are live.
7. Verify `/`, `/help`, `/cases`, the hero image, GitHub icon, audio/case assets, `/health`, capabilities, and browser-to-API CORS. Check the live browser experience.
8. Update the README with verified game/API links and hosting providers, then push a documentation commit with `[skip render]` if automatic deploys are enabled later.

A successful deployment request is not proof that a service is live. Verify the terminal deploy status and public HTTP behavior before publishing links as working.

## Free-tier behavior

Render Free web services sleep after 15 minutes without incoming traffic and may take about one minute to wake. PARADOX uses bounded API timeouts and deterministic local fallbacks, so an unavailable optional backend does not prevent the core investigation.

Free web-service files are ephemeral: the SQLite cache and request counters can reset on sleep, restart, or redeploy. Browser saves use IndexedDB and remain separate from server storage. The app's per-instance AI quotas are not a durable account-wide billing ceiling; Groq account limits also apply.

Static sites and web services share workspace usage allowances. Keep the existing workspace's bandwidth, build minutes, and free instance hours in mind. This configuration does not authorize paid upgrades or usage purchases.

## Cloudflare Pages alternative

The frontend can also run independently on Cloudflare Pages:

```text
Root directory: frontend
Build command: npm ci && npm run build
Build output directory: dist
NODE_VERSION=22
```

Set `VITE_OFFLINE_ONLY=true` for standalone play. To connect the Render API, set `VITE_OFFLINE_ONLY=false` and `VITE_API_BASE_URL` to its HTTPS origin, then add the Cloudflare origin to the backend's `ALLOWED_ORIGINS`.

The source `frontend/public/_redirects` and `_headers` files supply Cloudflare-specific routing and headers. Keep individual assets below the host's size limits. The generated `frontend/dist/` directory is rebuilt for every release and is not committed.

## Local verification

```bash
./scripts/test.sh
./scripts/build.sh
cd frontend
npx playwright install chromium
npm run test:e2e
```

For an existing local production preview, set `PARADOX_E2E_BASE_URL=http://127.0.0.1:4173`. Playwright starts its own local Vite server when this override is omitted. Do not run state-changing browser tests against a live production API; use an isolated environment or an offline build for regression suites.
