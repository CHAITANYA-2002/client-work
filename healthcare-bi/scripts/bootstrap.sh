#!/usr/bin/env bash
# Yantrabook one-command bootstrap: deps -> deterministic database -> both servers.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> Python dependencies"
pip install -q -r requirements.txt

echo "==> Building deterministic demo database"
python etl/generate_raw.py
python etl/run_etl.py
python etl/seed_ops.py

echo "==> Frontend dependencies"
(cd web && npm ci --no-audit --no-fund)

echo "==> Starting API on :8000 and web on :5173"
python -m uvicorn api.main:app --port 8000 &
API_PID=$!
trap 'kill $API_PID 2>/dev/null' EXIT
(cd web && npm run dev)
