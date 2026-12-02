#!/usr/bin/env bash
# Local dev/preview: build the static frontend once, then serve everything from FastAPI.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -x backend/.venv/bin/python ]; then
  python3 -m venv backend/.venv
  backend/.venv/bin/pip install -q --upgrade pip
  backend/.venv/bin/pip install -q -r backend/requirements.txt
fi

if [ ! -f frontend/out/index.html ] || [ "${REBUILD_FRONTEND:-0}" = "1" ]; then
  (cd frontend && (command -v pnpm >/dev/null || corepack enable) && pnpm install --frozen-lockfile && pnpm build)
fi

export STATIC_DIR="$(pwd)/frontend/out"
cd backend
exec .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-3000}"
