# Local Typography Assets (`frontend/public/assets/fonts/`)

PARADOX bundles all typography **100% locally via `@fontsource/*` npm packages** imported in `frontend/src/styles/` so Vite serves crisp WOFF2 font files directly from local assets with zero external Google Fonts / CDN network calls (works completely offline).

## Bundled Font Families

1. **Cinzel** (`@fontsource/cinzel`) — Display serif for case titles, chapter cards, and neo-noir headers.
   - License: SIL Open Font License 1.1 (OFL-1.1)
2. **Cormorant Garamond** (`@fontsource/cormorant-garamond`) — Editorial serif for narrative prose, witness statements, and dossier excerpts.
   - License: SIL Open Font License 1.1 (OFL-1.1)
3. **Manrope** (`@fontsource/manrope`) — Geometric sans-serif for crisp HUD controls, dialogue options, and accessibility readability.
   - License: SIL Open Font License 1.1 (OFL-1.1)
4. **IBM Plex Mono** (`@fontsource/ibm-plex-mono`) — Monospace typeface for timestamps, case seeds, forensic telemetry, and timeline indices.
   - License: SIL Open Font License 1.1 (OFL-1.1)

See root `ASSET_LICENSES.md` for full creator credits and license terms.
