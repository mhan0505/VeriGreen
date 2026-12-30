#!/bin/sh
set -eu
ROOT="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
cd "$ROOT"
mkdir -p .grok

# Optional local graph runtime (GET /health, POST /analyze on 127.0.0.1:8787).
# The service lives beside this repo (FinGraph_GreenBond_Data/07_Analysis_Service).
# When it is unavailable the web app keeps working with the approved replay file.
SERVICE_DIR="$ROOT/../FinGraph_GreenBond_Data/07_Analysis_Service"
if [ -d "$SERVICE_DIR" ] && command -v python3 >/dev/null 2>&1 \
  && python3 -c "import fastapi, uvicorn" >/dev/null 2>&1; then
  if ! curl -sf -o /dev/null --max-time 2 http://127.0.0.1:8787/health; then
    (cd "$SERVICE_DIR" && python3 -m uvicorn analysis_api:app --host 127.0.0.1 --port 8787 >>"$ROOT/.grok/analysis-service.log" 2>&1 &)
  fi
fi

if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:8080/; then
  exit 0
fi
npm run dev >>.grok/product-dev.log 2>&1 &
