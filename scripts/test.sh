#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OFFLINE_MODE=false

for arg in "$@"; do
  case "$arg" in
    --offline|--frontend-only)
      OFFLINE_MODE=true
      ;;
    *)
      echo "Unknown option: $arg" >&2
      echo "Usage: $0 [--offline|--frontend-only]" >&2
      exit 1
      ;;
  esac
done

echo "[PARADOX] Running frontend typecheck, lint, and unit tests..."
cd "$ROOT_DIR/frontend"
npm run typecheck
npm run format:check
npm run lint
npm run test -- --run

if [ "$OFFLINE_MODE" = false ] && [ -x "$ROOT_DIR/backend/.venv/bin/pytest" ] && [ -d "$ROOT_DIR/backend/tests" ]; then
  echo "[PARADOX] Running backend lint and pytest suite..."
  cd "$ROOT_DIR"
  if [ -x "$ROOT_DIR/backend/.venv/bin/ruff" ]; then
    "$ROOT_DIR/backend/.venv/bin/ruff" check backend
  fi
  "$ROOT_DIR/backend/.venv/bin/pytest" backend/tests -v
else
  echo "[PARADOX] Skipping backend tests (offline mode or backend venv not present)."
fi

echo "[PARADOX] All checks passed."
