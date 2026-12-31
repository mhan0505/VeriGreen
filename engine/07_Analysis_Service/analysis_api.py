#!/usr/bin/env python3
"""VeriGreen graph runtime service (local HTTP surface).

Thin FastAPI wrapper around engine_core, which holds the whole pipeline:

    AnalysisRequest (sentinel-analysis-v1)
      -> build_graph.py     (sentinel-graph-v1)
      -> run_rules.py       (domain rules R1-R4, unchanged)
      -> generic_rules.py   (structural rules G1-G9)
      -> AnalysisResult     (sentinel-analysis-v1)

Run:
    cd FinGraph_GreenBond_Data/07_Analysis_Service
    uvicorn analysis_api:app --host 127.0.0.1 --port 8787

The web app already points at http://127.0.0.1:8787 (VITE_ANALYSIS_URL) and
falls back to the approved replay file / an explicit empty result when this
service is down, so the service is strictly additive. A hosted copy of this
engine runs on Vercel (vercel_deploy/README.md); point VITE_ANALYSIS_URL at
it to use the same rules with zero local setup.
"""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from engine_core import (
    DOMAIN_RULES,
    ENGINE_NAME,
    ENGINE_VERSION,
    GENERIC_RULES,
    analyze_payload,
    health_payload,
)

app = FastAPI(title="VeriGreen graph engine", version=ENGINE_VERSION)
app.add_middleware(
    CORSMiddleware,
    # The web app calls this service straight from the browser; the service is
    # a localhost analysis endpoint with no credentials and no write access.
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, Any]:
    return health_payload()


@app.post("/analyze")
def analyze_request(request: dict[str, Any]) -> JSONResponse:
    status, payload = analyze_payload(request)
    return JSONResponse(payload, status_code=status)
