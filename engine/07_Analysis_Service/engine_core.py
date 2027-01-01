#!/usr/bin/env python3
"""Pure-stdlib engine core shared by every serving surface.

`analysis_api.py` (FastAPI, local uvicorn) and the hosted Vercel function
(vercel_deploy/api/) both delegate here so there is exactly one pipeline
implementation:

    AnalysisRequest (sentinel-analysis-v1)
      -> build_graph.py     (sentinel-graph-v1)
      -> run_rules.py       (domain rules R1-R4, unchanged)
      -> generic_rules.py   (structural rules G1-G9)
      -> AnalysisResult     (sentinel-analysis-v1)

Determinism contract: when requestId starts with "run-dev-replay-", the
generic layer is skipped so pinned replays stay byte-identical to the
approved fixtures. Live workspaces (user-imported bonds) get both layers.
"""

from __future__ import annotations

import hashlib
import sys
from pathlib import Path
from typing import Any

_HERE = Path(__file__).resolve().parent
_ROOT = _HERE.parent
for _path in (
    str(_HERE),
    str(_ROOT / "06_Graph" / "minhanh"),
    str(_ROOT / "06_Graph" / "baohan"),
):
    if _path not in sys.path:
        sys.path.insert(0, _path)

from build_graph import GraphBuildError, build_graph  # noqa: E402
import generic_rules  # noqa: E402
from run_rules import analyze as run_domain_rules  # noqa: E402

ENGINE_NAME = "verigreen-graph"
ENGINE_VERSION = "1.2.2"
DOMAIN_RULES = ["R1", "R2", "R3", "R4"]
GENERIC_RULES = ["G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8", "G9"]
REPLAY_REQUEST_PREFIX = "run-dev-replay-"
# Fingerprint the loaded module at startup, including its actual line endings.
GENERIC_RULES_SHA256 = hashlib.sha256(Path(generic_rules.__file__).read_bytes()).hexdigest()


def health_payload() -> dict[str, Any]:
    return {
        "status": "ok",
        "engine": ENGINE_NAME,
        "version": ENGINE_VERSION,
        "contract": "sentinel-analysis-v1",
        "graphSchema": "sentinel-graph-v1",
        "domainRules": DOMAIN_RULES,
        "genericRules": GENERIC_RULES,
        "genericRulesSha256": GENERIC_RULES_SHA256,
    }


def analyze_payload(request: Any) -> tuple[int, dict[str, Any]]:
    """Run the full pipeline on a parsed request dict.

    Returns ``(http_status, response_body)`` so every HTTP surface maps
    malformed payloads to 400/422 and never leaks a 500.
    """
    if not isinstance(request, dict):
        return 400, {"error": "AnalysisRequest must be a JSON object."}
    if request.get("contractVersion") != "sentinel-analysis-v1":
        return 422, {
            "error": "Invalid AnalysisRequest: contractVersion must be sentinel-analysis-v1."
        }
    request_id = request.get("requestId")
    if not isinstance(request_id, str) or not request_id.strip():
        return 422, {
            "error": "Invalid AnalysisRequest: requestId must be a non-empty string."
        }
    if not isinstance(request.get("workspace"), dict):
        return 422, {"error": "Invalid AnalysisRequest: workspace must be an object."}
    try:
        graph = build_graph(request)
    except GraphBuildError as error:
        return 422, {"error": f"Invalid AnalysisRequest: {error}"}
    except (KeyError, TypeError, ValueError, AttributeError, IndexError) as error:
        # build_graph indexes the request directly; a malformed payload must be
        # rejected as an invalid request (422), never surface as a server error.
        detail = f"{type(error).__name__}: {error}"
        return 422, {"error": f"Invalid AnalysisRequest: {detail}"}

    result = run_domain_rules(graph)
    generic_applied = not request_id.startswith(REPLAY_REQUEST_PREFIX)
    generic_findings: list[dict[str, Any]] = []
    if generic_applied:
        generic_findings = generic_rules.run_generic_rules(graph)
        existing_ids = {finding["id"] for finding in result["findings"]}
        generic_findings = [f for f in generic_findings if f["id"] not in existing_ids]
        result["findings"] = result["findings"] + generic_findings

    result["engine"] = {
        "name": ENGINE_NAME,
        "version": ENGINE_VERSION,
        "graphSchema": graph.get("schemaVersion"),
        "domainRules": DOMAIN_RULES,
        "genericRules": GENERIC_RULES if generic_applied else [],
        "genericApplied": generic_applied,
        "graphNodes": len(graph.get("nodes", [])),
        "graphEdges": len(graph.get("edges", [])),
    }
    if generic_applied:
        # Server-side quote re-check (G7 input): counts are provenance, the
        # mismatch itself surfaces as a G7 finding per bond.
        check = generic_rules.quote_verification(graph)
        result["engine"]["quotesChecked"] = check["checked"]
        result["engine"]["quotesMismatched"] = check["mismatched"]
        result["engine"]["quotesUnchecked"] = check["unverifiable"]
    return 200, result
