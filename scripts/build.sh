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

echo "[PARADOX] Building frontend production bundle..."
cd "$ROOT_DIR/frontend"
if [ "$OFFLINE_MODE" = true ]; then
  export VITE_OFFLINE_ONLY=true
fi
npx tsc --noEmit
npm run build

echo "[PARADOX] Frontend bundle ready at frontend/dist/"
