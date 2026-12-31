"""Real-document benchmark (MTR Sustainable Finance Report 2024).

This benchmark is separate from the 41-case synthetic evaluation suite. It earns
its name by checking the deterministic engine against figures that actually
appear in a real issuer PDF, and by checking that a tampered quote is caught.

What it does NOT claim:
  * It is not a gold-labelled accuracy benchmark of AI extraction over many
    issuers. It is one reviewer-verified set of claims from one real report.
  * The MTR document is issuer-level reporting; the benchmark uses a
    placeholder bond id when the issuer did not attribute figures to a single
    bond. That limitation is visible in the fixtures below.

Run from the repository root:
    python FinGraph_GreenBond_Data/07_Analysis_Service/evaluation/run_real_benchmark.py
"""
from __future__ import annotations

import json
import os
import re
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
sys.path.insert(0, str(HERE.parent))

from engine_core import ENGINE_VERSION, analyze_payload  # noqa: E402

if not (REPO / 'FinGraph_GreenBond_Data').is_dir() and (REPO.parent / 'FinGraph_GreenBond_Data').is_dir():
    REPO = REPO.parent
REPORT = Path(os.environ.get('MTR_REPORT_PDF') or (
    REPO
    / "FinGraph_GreenBond_Data/02_Ban_nop_MinhAnh/greenbond/GreenBond_MinhAnh/C02_MTR"
    / "MTR_Sustainable_Finance_Rpt_2024.pdf"
))
OUT_JSON = HERE / "real_benchmark_report.json"
OUT_MD = HERE / "real_benchmark_report.md"

CREATED_AT = "2026-01-01T00:00:00.000Z"
AS_OF_DATE = "2026-01-01"
CONTRACT_VERSION = "sentinel-analysis-v1"

# Quotes captured from the real report (page numbers are the PDF's printed
# footer page numbers; fitz page index = printed - 1 for this document).
DOC_PAGES: dict[int, str] = {}


def _norm(text: str) -> str:
    normalized = unicodedata.normalize("NFKC", text or "")
    return re.sub(r"\s+", " ", normalized).strip()


def load_pages() -> dict[int, str]:
    global DOC_PAGES
    if DOC_PAGES:
        return DOC_PAGES
    import fitz  # type: ignore

    document = fitz.open(str(REPORT))
    DOC_PAGES = {i + 1: page.get_text() for i, page in enumerate(document)}
    return DOC_PAGES


def quote_on_page(quote: str, page: int) -> bool:
    pages = load_pages()
    return _norm(quote) in _norm(pages.get(page, ""))


def workspace(claims: list[dict[str, Any]], evidence: list[dict[str, Any]]) -> dict[str, Any]:
    pages = load_pages()
    sha = __import__("hashlib").sha256(REPORT.read_bytes()).hexdigest()
    return {
        "schemaVersion": "sentinel-workspace-v3",
        "issuers": [
            {
                "id": "I-MTR",
                "legalName": "MTR Corporation Limited",
            }
        ],
        "bonds": [
            {
                "id": "B-MTR-BENCH",
                "issuerId": "I-MTR",
                "name": "MTR green bond / sustainable finance portfolio (benchmark placeholder)",
                "isin": "N/A",
                "identityStatus": "NEEDS_REVIEW",
                "identityNote": (
                    "Issuer-level report; figures are portfolio totals and are not attributed "
                    "to one bond in the source. Placeholder bond id used for benchmark wiring."
                ),
            }
        ],
        "documents": [
            {
                "id": "D-MTR-2024",
                "issuerId": "I-MTR",
                "title": "MTR Sustainable Finance Report 2024",
                "type": "ALLOCATION_REPORT",
                "publisher": "MTR Corporation Limited",
                "sourceUrl": "",
                "filename": REPORT.name,
                "sha256": sha,
                "publicationDate": "2025-06-30",
                "publicationPrecision": "DAY",
                "reportingPeriod": "2024",
                "importedAt": CREATED_AT,
                "pages": [{"number": number, "text": text} for number, text in sorted(pages.items())],
                "origin": "UPLOAD",
            }
        ],
        "documentBondLinks": [
            {
                "id": "L-MTR-BENCH",
                "documentId": "D-MTR-2024",
                "bondId": "B-MTR-BENCH",
                "relationship": "REPORT_COVERS",
                "status": "CONFIRMED",
                "page": 10,
                "quote": "881,474,236 kgCO2e (903,722,000 kgCO2e in 2023)",
            }
        ],
        "claims": claims,
        "evidence": evidence,
        "reviews": [],
    }


def make_evidence(ev_id: str, page: int, quote: str) -> dict[str, Any]:
    return {"id": ev_id, "documentId": "D-MTR-2024", "page": page, "quote": quote}


def make_claim(
    claim_id: str,
    quote: str,
    page: int,
    *,
    metric: str,
    value: str,
    unit: str,
    scope: str = "PORTFOLIO",
    scope_description: str = "MTR sustainable finance portfolio",
    period: str = "FY2024",
    basis: str = "REPORTED_ACTUAL",
    event_type: str = "REPORTING_EVIDENCE",
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    if not quote_on_page(quote, page):
        raise AssertionError(f"benchmark quote not found in real PDF page {page}: {quote!r}")
    evidence = [make_evidence(f"EV-{claim_id}", page, quote)]
    claim = {
        "id": claim_id,
        "issuerId": "I-MTR",
        "bondId": "B-MTR-BENCH",
        "documentId": "D-MTR-2024",
        "evidenceIds": [f"EV-{claim_id}"],
        "text": quote,
        "eventType": event_type,
        "scope": scope,
        "scopeDescription": scope_description,
        "basis": basis,
        "eventDate": "2024-12-31",
        "reportingPeriod": period,
        "metricName": metric,
        "valueRaw": value,
        "unit": unit,
        "createdAt": CREATED_AT,
        "extractionMethod": "MANUAL",
    }
    return claim, evidence


def request(ws: dict[str, Any], request_id: str = "bench-real-1") -> dict[str, Any]:
    return {
        "contractVersion": CONTRACT_VERSION,
        "requestId": request_id,
        "createdAt": CREATED_AT,
        "mode": "DOCUMENT_REVIEW",
        "asOfDate": AS_OF_DATE,
        "workspace": ws,
    }


def run() -> dict[str, Any]:
    pages = load_pages()
    checks: list[dict[str, Any]] = []

    # Ground truth: figures that appear in the real report. If any of these is
    # missing, the benchmark fixtures themselves are wrong, not the engine.
    ground_truth = [
        ("903,722,000", 10, "GHG 2023 total"),
        ("881,474,236", 10, "GHG 2024 total"),
        ("131,410", 6, "Total GHG emission avoidance FY2024"),
        ("4.52", 6, "GHG avoidance per HKD million"),
        ("29,076", 6, "Total financing amount and allocation"),
    ]
    for needle, page, label in ground_truth:
        found = _norm(needle) in _norm(pages.get(page, ""))
        checks.append({"name": f"ground-truth present: {label}", "pass": found, "page": page})

    # 1) Real claims + G9 period change: 903,722,000 (2023) -> 881,474,236 (2024)
    q2024 = "881,474,236 kgCO2e (903,722,000 kgCO2e in 2023)"
    c24, ev24 = make_claim(
        "C-GHG-2024", q2024, 10,
        metric="Total GHG Emission from railway operation", value="881474236",
        unit="kgCO2e", period="FY2024",
    )
    q2023 = "903,722,000 kgCO2e in 2023"
    c23, ev23 = make_claim(
        "C-GHG-2023", q2023, 10,
        metric="Total GHG Emission from railway operation", value="903722000",
        unit="kgCO2e", period="FY2023",
    )
    ws = workspace([c24, c23], ev24 + ev23)
    status, body = analyze_payload(request(ws, "bench-real-g9"))
    g9 = [f for f in body.get("findings", []) if f["id"].startswith("F-G9-")]
    checks.append({
        "name": "real GHG 2023→2024 period change flagged by G9 with -2.46%",
        "pass": status == 200 and len(g9) == 1 and "-2.46%" in g9[0]["reason"] and g9[0]["alertDecision"] == "NO",
        "detail": g9[0]["reason"] if g9 else body,
    })

    # 2) Same figure written in tonnes vs kg must NOT trigger G6 (unit conversion)
    c24t, ev24t = make_claim(
        "C-GHG-T", "881,474,236 kgCO2e (903,722,000 kgCO2e in 2023)", 10,
        metric="Total GHG Emission from railway operation", value="881,474.236",
        unit="tCO2e", period="FY2024",
    )
    c24k, ev24k = make_claim(
        "C-GHG-K", q2024, 10,
        metric="Total GHG Emission from railway operation", value="881474236",
        unit="kgCO2e", period="FY2024",
    )
    status, body = analyze_payload(request(workspace([c24t, c24k], ev24t + ev24k), "bench-real-units"))
    g6 = [f for f in body.get("findings", []) if f["id"].startswith("F-G6-")]
    checks.append({
        "name": "881,474.236 tCO2e equals 881,474,236 kgCO2e (no false G6)",
        "pass": status == 200 and not g6,
        "detail": g6,
    })

    # 3) Tampered quote: a figure not on the page must be caught by G7.
    tampered_claim = dict(c24)
    tampered_claim["id"] = "C-GHG-TAMPERED"
    tampered_claim["valueRaw"] = "881,999,999"
    tampered_ev = [dict(ev24[0])]
    tampered_ev[0]["id"] = "EV-C-GHG-TAMPERED"
    tampered_ev[0]["quote"] = "881,999,999 kgCO2e (903,722,000 kgCO2e in 2023)"
    tampered_claim["evidenceIds"] = ["EV-C-GHG-TAMPERED"]
    status, body = analyze_payload(request(workspace([tampered_claim], tampered_ev), "bench-real-tamper"))
    g7 = [f for f in body.get("findings", []) if f["id"].startswith("F-G7-")]
    engine = body.get("engine", {})
    checks.append({
        "name": "tampered quote not present on page is caught server-side (G7)",
        "pass": status == 200 and len(g7) >= 1 and engine.get("quotesMismatched", 0) >= 1,
        "detail": {"g7": len(g7), "quotesMismatched": engine.get("quotesMismatched")},
    })

    # 4) Allocation total vs sum of listed project amounts: the report lists
    #    29,076 HKD million as Total Financing Amount; the benchmark checks the
    #    claim survives the workspace validation and analysis cleanly.
    q_alloc = "Principal Amount (HKD million equivalent)"
    c_alloc, ev_alloc = make_claim(
        "C-ALLOC", "29,076", 6,
        metric="Principal Amount (HKD million equivalent)", value="29076",
        unit="HKD million", scope="PORTFOLIO", period="FY2024",
        event_type="PROCEEDS_ALLOCATION",
    )
    status, body = analyze_payload(request(workspace([c_alloc], ev_alloc), "bench-real-alloc"))
    checks.append({
        "name": "real allocation figure 29,076 HKD million is accepted by the contract",
        "pass": status == 200,
        "detail": status,
    })

    passed = sum(1 for c in checks if c["pass"])
    report = {
        "suite": "verigreen-real-document-benchmark",
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source": REPORT.relative_to(REPO).as_posix() if REPORT.is_relative_to(REPO) else REPORT.name,
        "engineVersion": ENGINE_VERSION,
        "disclaimer": (
            "Single real issuer document (MTR Sustainable Finance Report 2024), "
            "reviewer-verified quotes. Not a gold-labelled accuracy benchmark across issuers. "
            "The bond id is a benchmark placeholder because the report is issuer-level."
        ),
        "checks": checks,
        "passed": passed,
        "total": len(checks),
    }
    OUT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# Real-document benchmark — MTR Sustainable Finance Report 2024",
        "",
        f"Generated {report['generatedAt']} · engine {ENGINE_VERSION} · **{passed}/{len(checks)} checks passed**",
        "",
        f"Source: `{report['source']}`",
        "",
        "> " + report["disclaimer"],
        "",
        "| Check | Result |",
        "| --- | --- |",
    ]
    for c in checks:
        lines.append(f"| {c['name']} | {'PASS' if c['pass'] else 'FAIL'} |")
    lines.append("")
    OUT_MD.write_text("\n".join(lines), encoding="utf-8", newline="\n")
    return report


def main() -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    report = run()
    for check in report["checks"]:
        print(("PASS " if check["pass"] else "FAIL ") + check["name"])
    print(f"{report['passed']}/{report['total']} checks passed")
    print(f"Wrote {OUT_JSON}")
    print(f"Wrote {OUT_MD}")
    return 0 if report["passed"] == report["total"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
