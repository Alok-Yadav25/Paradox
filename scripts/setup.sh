#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND_ONLY=false

for arg in "$@"; do
  case "$arg" in
    --offline|--frontend-only)
      FRONTEND_ONLY=true
      ;;
    *)
      echo "Unknown option: $arg" >&2
      echo "Usage: $0 [--offline|--frontend-only]" >&2
      exit 1
      ;;
  esac
done

echo "[PARADOX] Setting up workspace in $ROOT_DIR (arch: $(uname -m))"

if [ ! -f "$ROOT_DIR/.env" ] && [ -f "$ROOT_DIR/.env.example" ]; then
  cp "$ROOT_DIR/.env.example" "$ROOT_DIR/.env"
  echo "[PARADOX] Created .env from .env.example"
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[PARADOX] Error: Node.js is required (>=20)." >&2
  exit 1
fi

echo "[PARADOX] Installing frontend dependencies..."
cd "$ROOT_DIR/frontend"
npm ci --cache "$ROOT_DIR/frontend/.cache/npm"

if [ "$FRONTEND_ONLY" = false ] && [ -d "$ROOT_DIR/backend" ]; then
  PYTHON_BIN=""
  if [ -x "/Library/Frameworks/Python.framework/Versions/3.12/bin/python3.12" ]; then
    PYTHON_BIN="/Library/Frameworks/Python.framework/Versions/3.12/bin/python3.12"
  elif command -v python3.12 >/dev/null 2>&1; then
    PYTHON_BIN="$(command -v python3.12)"
  elif command -v python3 >/dev/null 2>&1; then
    PYTHON_BIN="$(command -v python3)"
  fi

  if [ -n "$PYTHON_BIN" ]; then
    if [ ! -d "$ROOT_DIR/backend/.venv" ]; then
      echo "[PARADOX] Creating Python virtual environment at backend/.venv..."
      "$PYTHON_BIN" -m venv "$ROOT_DIR/backend/.venv"
    fi
    if [ -f "$ROOT_DIR/backend/requirements.txt" ]; then
      echo "[PARADOX] Installing backend dependencies into backend/.venv..."
      "$ROOT_DIR/backend/.venv/bin/pip" install --upgrade pip >/dev/null
      "$ROOT_DIR/backend/.venv/bin/pip" install -r "$ROOT_DIR/backend/requirements.txt"
    fi
  else
    echo "[PARADOX] Warning: Python 3 not found; skipping backend setup (offline mode still works)."
  fi
else
  echo "[PARADOX] Skipping backend setup (frontend-only/offline or backend/ absent)."
fi

echo "[PARADOX] Setup complete."
