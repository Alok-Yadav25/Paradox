#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OFFLINE_MODE="${VITE_OFFLINE_ONLY:-false}"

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

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  echo ""
  echo "[PARADOX] Shutting down local dev servers..."
  if [ -n "$FRONTEND_PID" ] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    kill "$FRONTEND_PID" 2>/dev/null || true
  fi
  if [ -n "$BACKEND_PID" ] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

if [ "$OFFLINE_MODE" != "true" ] && [ -x "$ROOT_DIR/backend/.venv/bin/uvicorn" ] && [ -f "$ROOT_DIR/backend/app/main.py" ]; then
  echo "[PARADOX] Starting FastAPI backend on http://127.0.0.1:8000 ..."
  (
    cd "$ROOT_DIR/backend"
    exec "$ROOT_DIR/backend/.venv/bin/uvicorn" app.main:app --host 127.0.0.1 --port 8000 --reload
  ) &
  BACKEND_PID=$!
else
  echo "[PARADOX] Running in frontend-only offline mode (no backend server started)."
  export VITE_OFFLINE_ONLY=true
fi

echo "[PARADOX] Starting Vite frontend on http://127.0.0.1:5173 ..."
cd "$ROOT_DIR/frontend"
npm run dev -- --host 127.0.0.1 --port 5173 &
FRONTEND_PID=$!

wait "$FRONTEND_PID"
