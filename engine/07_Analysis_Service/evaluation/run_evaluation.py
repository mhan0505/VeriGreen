#!/usr/bin/env python3
"""Synthetic evaluation suite for the VeriGreen graph runtime service.

Run from anywhere:
    python run_evaluation.py

The script POSTs hand-built synthetic workspaces to the FastAPI app through
TestClient, checks explicit expectations derived from the pipeline rules
(R1-R4 in 06_Graph/baohan/run_rules.py, G1-G6 in generic_rules.py), and
regenerates evaluation_report.json / evaluation_report.md next to this file.

Only the standard library plus FastAPI's TestClient are used.
"""

from __future__ import annotations

import copy
import hashlib
import json
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

EVAL_DIR = Path(__file__).resolve().parent
SERVICE_DIR = EVAL_DIR.parent
if str(SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(SERVICE_DIR))

from fastapi.testclient import TestClient  # noqa: E402

from analysis_api import app  # noqa: E402

CLIENT = TestClient(app, raise_server_exceptions=False)

CONTRACT_VERSION = "sentinel-analysis-v1"
SCHEMA_VERSION = "green-bond-v2"
CREATED_AT = "2026-12-30T00:00:00.000Z"
AS_OF_DATE = "2026-12-30"
DISCLAIMER = (
    "Hand-built evaluation suite — not an accuracy claim on real-world or issuer "
    "data. Most cases are synthetic; the real_data_mtr family is hand-labelled "
    "from verified quotes of the real MTR Sustainable Finance Report 2024 "
    "(see demo_claims_candidates.md). Figures describe this suite only."
)

ALLOWED_STATUSES = {"SUPPORTED", "CONTRADICTED", "UNVERIFIED", "OUTDATED"}
ALLOWED_ALERTS = {"YES", "NO", "NEEDS_REVIEW"}
DOMAIN_RULES = ["R1", "R2", "R3", "R4"]
GENERIC_RULES = ["G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8", "G9"]


# ---------------------------------------------------------------------------
# Synthetic workspace builder (inline; does not import test_service)
# ---------------------------------------------------------------------------


def _norm(text: Any) -> str:
    return " ".join(unicodedata.normalize("NFKC", str(text)).split())


class WorkspaceBuilder:
    """Builds a workspace that also satisfies the client validateWorkspace rules:
    evidence quotes occur on the cited page, evidence documents match claim
    documents, link relationships use the enum, pages are numbered from 1 and
    reviews is present.
    """

    def __init__(self, issuer_id: str = "I-EVAL", issuer_name: str = "Eval Synthetic Transit Authority"):
        self.issuer_id = issuer_id
        self._docs: dict[str, dict[str, Any]] = {}
        self._links: set[tuple[str, str]] = set()
        self.ws: dict[str, Any] = {
            "schemaVersion": SCHEMA_VERSION,
            "issuers": [{"id": issuer_id, "legalName": issuer_name}],
            "bonds": [],
            "documents": [],
            "documentBondLinks": [],
            "claims": [],
            "evidence": [],
            "reviews": [],
        }

    def bond(self, bond_id: str, name: str | None = None, isin: str | None = None) -> "WorkspaceBuilder":
        self.ws["bonds"].append(
            {
                "id": bond_id,
                "issuerId": self.issuer_id,
                "name": name or f"Synthetic Green Bond {bond_id}",
                "isin": isin or "XS" + hashlib.sha256(bond_id.encode("utf-8")).hexdigest()[:10].upper(),
                "identityStatus": "CONFIRMED",
                "identityNote": "Synthetic evaluation workspace.",
            }
        )
        return self

    def document(
        self,
        doc_id: str,
        publication_date: str | None = "2024-06-30",
        pages: list[str] | None = None,
        title: str | None = None,
        doc_type: str = "ALLOCATION_REPORT",
        period: str = "2024",
    ) -> "WorkspaceBuilder":
        if pages is None:
            pages = [f"Synthetic source document {doc_id}, page 1."]
        pages = [text if text else "(blank page)" for text in pages]
        doc = {
            "id": doc_id,
            "issuerId": self.issuer_id,
            "title": title or f"Synthetic document {doc_id}",
            "type": doc_type,
            "publisher": "Eval Synthetic Issuer",
            "sourceUrl": "",
            "filename": f"{doc_id.lower()}.pdf",
            "sha256": hashlib.sha256(doc_id.encode("utf-8")).hexdigest(),
            "publicationDate": publication_date,
            "publicationPrecision": "DAY" if publication_date else "UNKNOWN",
            "reportingPeriod": period,
            "importedAt": CREATED_AT,
            "pages": [{"number": i + 1, "text": text} for i, text in enumerate(pages)],
            "origin": "UPLOAD",
        }
        self._docs[doc_id] = doc
        self.ws["documents"].append(doc)
        return self

    def link(self, doc_id: str, bond_id: str, relationship: str = "REPORT_COVERS") -> "WorkspaceBuilder":
        key = (doc_id, bond_id)
        if key in self._links:
            return self
        self._links.add(key)
        quote = self._docs[doc_id]["pages"][0]["text"]
        self.ws["documentBondLinks"].append(
            {
                "id": f"L-{doc_id}-{bond_id}",
                "documentId": doc_id,
                "bondId": bond_id,
                "relationship": relationship,
                "status": "CONFIRMED",
                "page": 1,
                "quote": quote,
            }
        )
        return self

    def claim(
        self,
        claim_id: str,
        doc_id: str,
        quote: str,
        page: int = 1,
        bond_id: str = "B-EVAL-1",
        evidence_ids: list[str] | None = None,
        **overrides: Any,
    ) -> "WorkspaceBuilder":
        doc = self._docs[doc_id]
        page_obj = next((p for p in doc["pages"] if p["number"] == page), None)
        if page_obj is None or _norm(quote) not in _norm(page_obj["text"]):
            raise AssertionError(f"quote for {claim_id} not found on {doc_id} page {page}")
        if evidence_ids is None:
            evidence_ids = [f"EV-{claim_id}"]
        for ev_id in evidence_ids:
            self.ws["evidence"].append(
                {"id": ev_id, "documentId": doc_id, "page": page, "quote": quote}
            )
        claim = {
            "id": claim_id,
            "issuerId": self.issuer_id,
            "bondId": bond_id,
            "documentId": doc_id,
            "evidenceIds": list(evidence_ids),
            "text": quote,
            "eventType": "REPORTING_EVIDENCE",
            "scope": "BOND",
            "scopeDescription": "whole bond",
            "basis": "REPORTED_ACTUAL",
            "eventDate": "2024-06-30",
            "reportingPeriod": "FY2024",
            "metricName": "Unspecified metric",
            "valueRaw": "0",
            "unit": "units",
            "createdAt": CREATED_AT,
            "extractionMethod": "MANUAL",
        }
        claim.update(overrides)
        self.ws["claims"].append(claim)
        return self

    def build(self) -> dict[str, Any]:
        return self.ws


def make_request(
    workspace: dict[str, Any],
    request_id: str = "run-eval-1",
    mode: str = "DOCUMENT_REVIEW",
    as_of_date: str | None = AS_OF_DATE,
) -> dict[str, Any]:
    return {
        "contractVersion": CONTRACT_VERSION,
        "requestId": request_id,
        "createdAt": CREATED_AT,
        "mode": mode,
        "asOfDate": as_of_date,
        "workspace": workspace,
    }


# ---------------------------------------------------------------------------
# Synthetic workspaces
# ---------------------------------------------------------------------------

T2_METRIC = "Bond proceeds allocated to T2 Concourse"


def ws_r2(value_a: str = "6051", value_b: str = "6177", bond_id: str = "B-EVAL-1") -> dict[str, Any]:
    p24 = "Bond proceeds allocated to T2 Concourse: 6,051 HK$ million as of 31 March 2024."
    p25 = "Bond proceeds allocated to T2 Concourse: 6,177 HK$ million as of 31 March 2025."
    b = WorkspaceBuilder().bond(bond_id)
    b.document("D-2024", "2024-08-30", [p24], period="2024")
    b.document("D-2025", "2025-08-29", [p25], period="2025")
    b.link("D-2024", bond_id).link("D-2025", bond_id)
    common = {
        "eventType": "PROCEEDS_ALLOCATION",
        "scope": "PROJECT",
        "scopeDescription": "T2 Concourse",
        "basis": "REPORTED_ACTUAL",
        "metricName": T2_METRIC,
        "unit": "HK$ million",
    }
    b.claim(
        "C-R2-1", "D-2024", p24,
        eventDate="2024-03-31", reportingPeriod="as of 31 March 2024", valueRaw=value_a, **common,
    )
    b.claim(
        "C-R2-2", "D-2025", p25,
        eventDate="2025-03-31", reportingPeriod="as of 31 March 2025", valueRaw=value_b, **common,
    )
    return b.build()


def ws_r1() -> dict[str, Any]:
    p24 = "Allocation status of the bond: Partially allocated."
    p25 = "Allocation status of the bond: Fully allocated."
    b = WorkspaceBuilder().bond("B-EVAL-1")
    b.document("D-2024", "2024-08-30", [p24], period="2024")
    b.document("D-2025", "2025-08-29", [p25], period="2025")
    b.link("D-2024", "B-EVAL-1").link("D-2025", "B-EVAL-1")
    common = {
        "eventType": "PROCEEDS_ALLOCATION",
        "scope": "BOND",
        "scopeDescription": "whole bond",
        "basis": "REPORTED_ACTUAL",
        "metricName": "Allocation status",
        "unit": "status",
    }
    b.claim("C-R1-1", "D-2024", p24, eventDate="2024-06-30", reportingPeriod="FY2024",
            valueRaw="Partially allocated", **common)
    b.claim("C-R1-2", "D-2025", p25, eventDate="2025-06-30", reportingPeriod="FY2025",
            valueRaw="Fully allocated", **common)
    return b.build()


def ws_r3() -> dict[str, Any]:
    e24 = "Estimated annual energy savings: 12,000 MWh."
    e25 = "Estimated annual energy savings: 12,000 MWh."
    m24 = "Estimated annual avoided emissions: 5,000 tCO2e/year."
    m25 = "Estimated annual avoided emissions: 4,000 tCO2e/year."
    b = WorkspaceBuilder().bond("B-EVAL-1")
    b.document("D-2024", "2024-08-30", [e24, m24], period="2024")
    b.document("D-2025", "2025-08-29", [e25, m25], period="2025")
    b.link("D-2024", "B-EVAL-1").link("D-2025", "B-EVAL-1")
    b.claim("C-R3-E1", "D-2024", e24, page=1, eventDate="2024-06-30", reportingPeriod="FY2024",
            scope="PROJECT", scopeDescription="solar project", basis="ESTIMATE",
            metricName="Estimated annual energy savings", valueRaw="12,000", unit="MWh")
    b.claim("C-R3-E2", "D-2025", e25, page=1, eventDate="2025-06-30", reportingPeriod="FY2025",
            scope="PROJECT", scopeDescription="solar project", basis="ESTIMATE",
            metricName="Estimated annual energy savings", valueRaw="12,000", unit="MWh")
    b.claim("C-R3-M1", "D-2024", m24, page=2, eventDate="2024-06-30", reportingPeriod="FY2024",
            basis="ESTIMATE", metricName="Estimated annual avoided emissions",
            valueRaw="5,000", unit="tCO2e/year")
    b.claim("C-R3-M2", "D-2025", m25, page=2, eventDate="2025-06-30", reportingPeriod="FY2025",
            basis="ESTIMATE", metricName="Estimated annual avoided emissions",
            valueRaw="4,000", unit="tCO2e/year")
    return b.build()


def ws_r4() -> dict[str, Any]:
    f24 = "Share of new financing in the reporting period: 45 %."
    a25 = "Proceeds allocated to eligible projects: 100 HK$ million."
    b = WorkspaceBuilder().bond("B-EVAL-1")
    b.document("D-2024", "2024-08-30", [f24], period="2024")
    b.document("D-2025", "2025-08-29", [a25], period="2025")
    b.link("D-2024", "B-EVAL-1").link("D-2025", "B-EVAL-1")
    common = {"eventType": "PROCEEDS_ALLOCATION", "scope": "BOND", "scopeDescription": "whole bond",
              "basis": "REPORTED_ACTUAL"}
    b.claim("C-R4-FIN", "D-2024", f24, eventDate="2024-06-30", reportingPeriod="FY2024",
            metricName="Share of new financing", valueRaw="45", unit="%", **common)
    b.claim("C-R4-ALLOC", "D-2025", a25, eventDate="2025-06-30", reportingPeriod="FY2025",
            metricName="Proceeds allocated", valueRaw="100", unit="HK$ million", **common)
    return b.build()


def ws_g1() -> dict[str, Any]:
    p23 = "Proceeds allocated: 100 HK$ million."
    p24 = "Proceeds allocated: 120,000 HK$ thousand (estimate)."
    b = WorkspaceBuilder().bond("B-EVAL-1")
    b.document("D-2023", "2023-08-31", [p23], period="2023")
    b.document("D-2024", "2024-08-31", [p24], period="2024")
    b.link("D-2023", "B-EVAL-1").link("D-2024", "B-EVAL-1")
    common = {"eventType": "PROCEEDS_ALLOCATION", "scope": "BOND", "scopeDescription": "whole bond",
              "basis": "REPORTED_ACTUAL", "metricName": "Proceeds allocated"}
    b.claim("C-G1-1", "D-2023", p23, eventDate="2023-06-30", reportingPeriod="FY2023",
            valueRaw="100", unit="HK$ million", **common)
    b.claim("C-G1-2", "D-2024", p24, eventDate="2024-06-30", reportingPeriod="FY2024",
            valueRaw="120,000", unit="HK$ thousand", **common)
    return b.build()


def ws_g2() -> dict[str, Any]:
    p1 = "Community investment (solar project): 1,200 hours."
    p2 = "Community investment (whole bond): 1,500 hours."
    b = WorkspaceBuilder().bond("B-EVAL-1")
    b.document("D-2024", "2024-08-31", [p1, p2], period="2024")
    b.link("D-2024", "B-EVAL-1")
    common = {"eventType": "REPORTING_EVIDENCE", "basis": "REPORTED_ACTUAL",
              "metricName": "Community investment", "unit": "hours"}
    b.claim("C-G2-1", "D-2024", p1, page=1, eventDate="2024-03-31", reportingPeriod="FY2024",
            scope="PROJECT", scopeDescription="solar project", valueRaw="1200", **common)
    b.claim("C-G2-2", "D-2024", p2, page=2, eventDate="2024-09-30", reportingPeriod="FY2024",
            scope="BOND", scopeDescription="whole bond", valueRaw="1500", **common)
    return b.build()


def ws_g3() -> dict[str, Any]:
    p24 = "Waste diverted: 800 tonnes (estimate)."
    p25 = "Waste diverted: 700 tonnes (reported actual)."
    b = WorkspaceBuilder().bond("B-EVAL-1")
    b.document("D-2024", "2024-08-31", [p24], period="2024")
    b.document("D-2025", "2025-08-31", [p25], period="2025")
    b.link("D-2024", "B-EVAL-1").link("D-2025", "B-EVAL-1")
    common = {"eventType": "REPORTING_EVIDENCE", "scope": "BOND", "scopeDescription": "whole bond",
              "metricName": "Waste diverted", "unit": "tonnes"}
    b.claim("C-G3-1", "D-2024", p24, eventDate="2024-06-30", reportingPeriod="FY2024",
            basis="ESTIMATE", valueRaw="800", **common)
    b.claim("C-G3-2", "D-2025", p25, eventDate="2025-06-30", reportingPeriod="FY2025",
            basis="REPORTED_ACTUAL", valueRaw="700", **common)
    return b.build()


def ws_g6() -> dict[str, Any]:
    p1 = "Proceeds allocated: 150 HK$ million (preliminary)."
    p2 = "Proceeds allocated: 155 HK$ million (restated)."
    b = WorkspaceBuilder().bond("B-EVAL-1")
    b.document("D-2024A", "2024-08-30", [p1], period="2024")
    b.document("D-2024B", "2024-11-30", [p2], period="2024")
    b.link("D-2024A", "B-EVAL-1").link("D-2024B", "B-EVAL-1")
    common = {"eventType": "PROCEEDS_ALLOCATION", "scope": "BOND", "scopeDescription": "whole bond",
              "basis": "REPORTED_ACTUAL", "metricName": "Proceeds allocated", "unit": "HK$ million",
              "reportingPeriod": "FY2024"}
    b.claim("C-G6-1", "D-2024A", p1, eventDate="2024-06-30", valueRaw="150", **common)
    b.claim("C-G6-2", "D-2024B", p2, eventDate="2024-09-30", valueRaw="155", **common)
    return b.build()


def ws_g5(include_dated: bool = True) -> dict[str, Any]:
    pu1 = "Community investment: 5 volunteering days."
    pu2 = "Training hours: 120 hours."
    pd = "Employee headcount: 1,200 people."
    b = WorkspaceBuilder().bond("B-EVAL-1")
    b.document("D-UNDATED", None, [pu1, pu2], title="Undated impact note", doc_type="IMPACT_REPORT", period="2024")
    b.link("D-UNDATED", "B-EVAL-1")
    b.claim("C-U1", "D-UNDATED", pu1, page=1, eventDate="2024-06-30", reportingPeriod="FY2024",
            metricName="Community investment", valueRaw="5", unit="volunteering days")
    b.claim("C-U2", "D-UNDATED", pu2, page=2, eventDate="2025-06-30", reportingPeriod="FY2025",
            metricName="Training hours", valueRaw="120", unit="hours")
    if include_dated:
        b.document("D-2024", "2024-08-31", [pd], period="2024")
        b.link("D-2024", "B-EVAL-1")
        b.claim("C-D1", "D-2024", pd, eventDate="2024-06-30", reportingPeriod="FY2024",
                metricName="Employee headcount", valueRaw="1,200", unit="people")
    return b.build()


def ws_rich() -> dict[str, Any]:
    """Synthetic non-AAHK workspace firing G1, G2, G3, G5 and G6 (never G4)."""
    p1 = "Proceeds allocated: 100 HK$ million"
    p2 = "Proceeds allocated: 120,000 HK$ thousand (estimate)"
    p3 = "Avoided emissions 50,000 tCO2e/year"
    p4 = "Avoided emissions 60,000 tCO2e/year (bond-level estimate)"
    p5 = "Proceeds allocated: 150 HK$ million (restated table)"
    b = WorkspaceBuilder().bond("B-RICH-1")
    b.document("D-RICH-1", "2023-06-30", [p1, p2, p5, p4], title="Rich allocation report", period="2023")
    b.document("D-RICH-2", None, [p3], title="Undated impact report", doc_type="IMPACT_REPORT", period="2024")
    b.link("D-RICH-1", "B-RICH-1").link("D-RICH-2", "B-RICH-1")
    b.claim("C-RICH-1", "D-RICH-1", p1, page=1, bond_id="B-RICH-1", eventDate="2023-06-30", reportingPeriod="FY2023",
            eventType="PROCEEDS_ALLOCATION", metricName="Proceeds allocated", valueRaw="100",
            unit="HK$ million", basis="REPORTED_ACTUAL")
    b.claim("C-RICH-2", "D-RICH-1", p2, page=2, bond_id="B-RICH-1", eventDate="2024-06-30", reportingPeriod="FY2024",
            eventType="PROCEEDS_ALLOCATION", metricName="Proceeds allocated", valueRaw="120",
            unit="HK$ thousand", basis="ESTIMATE")
    b.claim("C-RICH-3", "D-RICH-2", p3, page=1, bond_id="B-RICH-1", eventDate="2024-06-30", reportingPeriod="FY2024",
            eventType="REPORTING_EVIDENCE", scope="PROJECT", scopeDescription="solar project",
            basis="ESTIMATE", metricName="Avoided emissions", valueRaw="50,000", unit="tCO2e/year")
    b.claim("C-RICH-4", "D-RICH-1", p5, page=3, bond_id="B-RICH-1", eventDate="2023-06-30", reportingPeriod="FY2023",
            eventType="PROCEEDS_ALLOCATION", metricName="Proceeds allocated", valueRaw="150",
            unit="HK$ million", basis="REPORTED_ACTUAL")
    b.claim("C-RICH-5", "D-RICH-1", p4, page=4, bond_id="B-RICH-1", eventDate="2024-06-30", reportingPeriod="FY2024",
            eventType="REPORTING_EVIDENCE", scope="BOND", scopeDescription="whole bond",
            basis="ESTIMATE", metricName="Avoided emissions", valueRaw="60,000", unit="tCO2e/year")
    return b.build()


def ws_mixed(bond_id: str = "B-MIX-1") -> dict[str, Any]:
    """Dated R2 chain (domain finding) plus a same-period G6 discrepancy."""
    p24 = "Bond proceeds allocated to T2 Concourse: 6,051 HK$ million as of 31 March 2024."
    p25 = "Bond proceeds allocated to T2 Concourse: 6,177 HK$ million as of 31 March 2025."
    pg1 = "Proceeds allocated: 150 HK$ million (preliminary)."
    pg2 = "Proceeds allocated: 155 HK$ million (restated)."
    b = WorkspaceBuilder().bond(bond_id)
    b.document("D-2024", "2024-08-30", [p24], period="2024")
    b.document("D-2025", "2025-08-29", [p25], period="2025")
    b.document("D-G6A", "2024-08-30", [pg1], period="2024")
    b.document("D-G6B", "2024-11-30", [pg2], period="2024")
    for doc in ("D-2024", "D-2025", "D-G6A", "D-G6B"):
        b.link(doc, bond_id)
    t2 = {"eventType": "PROCEEDS_ALLOCATION", "scope": "PROJECT", "scopeDescription": "T2 Concourse",
          "basis": "REPORTED_ACTUAL", "metricName": T2_METRIC, "unit": "HK$ million"}
    b.claim("C-R2-1", "D-2024", p24, bond_id=bond_id, eventDate="2024-03-31", reportingPeriod="as of 31 March 2024",
            valueRaw="6051", **t2)
    b.claim("C-R2-2", "D-2025", p25, bond_id=bond_id, eventDate="2025-03-31", reportingPeriod="as of 31 March 2025",
            valueRaw="6177", **t2)
    g6 = {"eventType": "PROCEEDS_ALLOCATION", "scope": "BOND", "scopeDescription": "whole bond",
          "basis": "REPORTED_ACTUAL", "metricName": "Proceeds allocated", "unit": "HK$ million",
          "reportingPeriod": "FY2024"}
    b.claim("C-G6-1", "D-G6A", pg1, bond_id=bond_id, eventDate="2024-06-30", valueRaw="150", **g6)
    b.claim("C-G6-2", "D-G6B", pg2, bond_id=bond_id, eventDate="2024-09-30", valueRaw="155", **g6)
    return b.build()


def ws_historical_replay() -> dict[str, Any]:
    """Dated R2 chain plus one undated-document claim, sent as HISTORICAL_REPLAY."""
    p24 = "Bond proceeds allocated to T2 Concourse: 6,051 HK$ million as of 31 March 2024."
    p25 = "Bond proceeds allocated to T2 Concourse: 6,177 HK$ million as of 31 March 2025."
    pu = "Biodiversity projects supported: 3 projects."
    b = WorkspaceBuilder().bond("B-HIST-1")
    b.document("D-2024", "2024-08-30", [p24], period="2024")
    b.document("D-2025", "2025-08-29", [p25], period="2025")
    b.document("D-UNDATED", None, [pu], title="Undated supplementary note", doc_type="IMPACT_REPORT", period="2024")
    b.link("D-2024", "B-HIST-1").link("D-2025", "B-HIST-1").link("D-UNDATED", "B-HIST-1")
    t2 = {"eventType": "PROCEEDS_ALLOCATION", "scope": "PROJECT", "scopeDescription": "T2 Concourse",
          "basis": "REPORTED_ACTUAL", "metricName": T2_METRIC, "unit": "HK$ million"}
    b.claim("C-R2-1", "D-2024", p24, eventDate="2024-03-31", reportingPeriod="as of 31 March 2024",
            bond_id="B-HIST-1", valueRaw="6051", **t2)
    b.claim("C-R2-2", "D-2025", p25, eventDate="2025-03-31", reportingPeriod="as of 31 March 2025",
            bond_id="B-HIST-1", valueRaw="6177", **t2)
    b.claim("C-HIST-U", "D-UNDATED", pu, eventDate="2024-06-30", reportingPeriod="FY2024",
            bond_id="B-HIST-1", metricName="Biodiversity projects", valueRaw="3", unit="projects")
    return b.build()


def ws_multi_bond_same_period() -> dict[str, Any]:
    p1 = "Proceeds allocated by Bond A: 100 HK$ million."
    p2 = "Proceeds allocated by Bond B: 200 HK$ million."
    b = WorkspaceBuilder().bond("B-A").bond("B-B")
    b.document("D-2024", "2024-08-30", [p1, p2], period="2024")
    b.link("D-2024", "B-A").link("D-2024", "B-B")
    common = {"eventType": "PROCEEDS_ALLOCATION", "scope": "BOND", "scopeDescription": "whole bond",
              "basis": "REPORTED_ACTUAL", "metricName": "Proceeds allocated", "unit": "HK$ million",
              "eventDate": "2024-06-30", "reportingPeriod": "FY2024"}
    b.claim("C-A1", "D-2024", p1, page=1, bond_id="B-A", valueRaw="100", **common)
    b.claim("C-B1", "D-2024", p2, page=2, bond_id="B-B", valueRaw="200", **common)
    return b.build()


def ws_multi_bond_r2() -> dict[str, Any]:
    a24 = "Bond A, T2 Concourse: 6,051 HK$ million as of 31 March 2024."
    b24 = "Bond B, T2 Concourse: 300 HK$ million as of 31 March 2024."
    a25 = "Bond A, T2 Concourse: 6,177 HK$ million as of 31 March 2025."
    b25 = "Bond B, T2 Concourse: 250 HK$ million as of 31 March 2025."
    b = WorkspaceBuilder().bond("B-A").bond("B-B")
    b.document("D-2024", "2024-08-30", [a24, b24], period="2024")
    b.document("D-2025", "2025-08-29", [a25, b25], period="2025")
    for doc in ("D-2024", "D-2025"):
        b.link(doc, "B-A").link(doc, "B-B")
    common = {"eventType": "PROCEEDS_ALLOCATION", "scope": "PROJECT", "scopeDescription": "T2 Concourse",
              "basis": "REPORTED_ACTUAL", "metricName": T2_METRIC, "unit": "HK$ million"}
    b.claim("C-A1", "D-2024", a24, page=1, bond_id="B-A", eventDate="2024-03-31",
            reportingPeriod="as of 31 March 2024", valueRaw="6051", **common)
    b.claim("C-A2", "D-2025", a25, page=1, bond_id="B-A", eventDate="2025-03-31",
            reportingPeriod="as of 31 March 2025", valueRaw="6177", **common)
    b.claim("C-B1", "D-2024", b24, page=2, bond_id="B-B", eventDate="2024-03-31",
            reportingPeriod="as of 31 March 2024", valueRaw="300", **common)
    b.claim("C-B2", "D-2025", b25, page=2, bond_id="B-B", eventDate="2025-03-31",
            reportingPeriod="as of 31 March 2025", valueRaw="250", **common)
    return b.build()


def ws_multi_bond_g1() -> dict[str, Any]:
    a23 = "Bond A proceeds allocated: 100 HK$ million."
    b23 = "Bond B proceeds allocated: 200 HK$ million."
    a24 = "Bond A proceeds allocated: 120,000 HK$ thousand."
    b24 = "Bond B proceeds allocated: 250,000 HK$ thousand."
    b = WorkspaceBuilder().bond("B-A").bond("B-B")
    b.document("D-2023", "2023-08-31", [a23, b23], period="2023")
    b.document("D-2024", "2024-08-31", [a24, b24], period="2024")
    for doc in ("D-2023", "D-2024"):
        b.link(doc, "B-A").link(doc, "B-B")
    common = {"eventType": "PROCEEDS_ALLOCATION", "scope": "BOND", "scopeDescription": "whole bond",
              "basis": "REPORTED_ACTUAL", "metricName": "Proceeds allocated"}
    b.claim("C-A1", "D-2023", a23, page=1, bond_id="B-A", eventDate="2023-06-30",
            reportingPeriod="FY2023", valueRaw="100", unit="HK$ million", **common)
    b.claim("C-A2", "D-2024", a24, page=1, bond_id="B-A", eventDate="2024-06-30",
            reportingPeriod="FY2024", valueRaw="120,000", unit="HK$ thousand", **common)
    b.claim("C-B1", "D-2023", b23, page=2, bond_id="B-B", eventDate="2023-06-30",
            reportingPeriod="FY2023", valueRaw="200", unit="HK$ million", **common)
    b.claim("C-B2", "D-2024", b24, page=2, bond_id="B-B", eventDate="2024-06-30",
            reportingPeriod="FY2024", valueRaw="250,000", unit="HK$ thousand", **common)
    return b.build()


def ws_negative_same_value() -> dict[str, Any]:
    p24 = "Bond proceeds allocated to T2 Concourse: 6,051 HK$ million as of 31 March 2024."
    p25 = "Bond proceeds allocated to T2 Concourse: 6,051 HK$ million as of 31 March 2025."
    b = WorkspaceBuilder().bond("B-NEG-1")
    b.document("D-2024", "2024-08-30", [p24], period="2024")
    b.document("D-2025", "2025-08-29", [p25], period="2025")
    b.link("D-2024", "B-NEG-1").link("D-2025", "B-NEG-1")
    common = {"eventType": "PROCEEDS_ALLOCATION", "scope": "PROJECT", "scopeDescription": "T2 Concourse",
              "basis": "REPORTED_ACTUAL", "metricName": T2_METRIC, "unit": "HK$ million"}
    b.claim("C-N1", "D-2024", p24, eventDate="2024-03-31", reportingPeriod="as of 31 March 2024",
            valueRaw="6051", bond_id="B-NEG-1", **common)
    b.claim("C-N2", "D-2025", p25, eventDate="2025-03-31", reportingPeriod="as of 31 March 2025",
            valueRaw="6051", bond_id="B-NEG-1", **common)
    return b.build()


def ws_negative_unrelated() -> dict[str, Any]:
    p24 = "Community engagement hours: 1,200 hours."
    p25 = "Community engagement hours: 1,800 hours."
    b = WorkspaceBuilder().bond("B-NEG-2")
    b.document("D-2024", "2024-08-30", [p24], period="2024")
    b.document("D-2025", "2025-08-29", [p25], period="2025")
    b.link("D-2024", "B-NEG-2").link("D-2025", "B-NEG-2")
    common = {"eventType": "REPORTING_EVIDENCE", "scope": "BOND", "scopeDescription": "whole bond",
              "basis": "REPORTED_ACTUAL", "metricName": "Community engagement hours", "unit": "hours"}
    b.claim("C-N3", "D-2024", p24, eventDate="2024-06-30", reportingPeriod="FY2024",
            valueRaw="1,200", bond_id="B-NEG-2", **common)
    b.claim("C-N4", "D-2025", p25, eventDate="2025-06-30", reportingPeriod="FY2025",
            valueRaw="1,800", bond_id="B-NEG-2", **common)
    return b.build()


def ws_negative_identical_duplicate() -> dict[str, Any]:
    p1 = "Proceeds allocated: 150 HK$ million (preliminary)."
    p2 = "Proceeds allocated: 150 HK$ million (confirmed)."
    b = WorkspaceBuilder().bond("B-NEG-3")
    b.document("D-2024A", "2024-08-30", [p1], period="2024")
    b.document("D-2024B", "2024-11-30", [p2], period="2024")
    b.link("D-2024A", "B-NEG-3").link("D-2024B", "B-NEG-3")
    common = {"eventType": "PROCEEDS_ALLOCATION", "scope": "BOND", "scopeDescription": "whole bond",
              "basis": "REPORTED_ACTUAL", "metricName": "Proceeds allocated", "unit": "HK$ million",
              "reportingPeriod": "FY2024"}
    b.claim("C-N5", "D-2024A", p1, eventDate="2024-06-30", valueRaw="150", bond_id="B-NEG-3", **common)
    b.claim("C-N6", "D-2024B", p2, eventDate="2024-09-30", valueRaw="150", bond_id="B-NEG-3", **common)
    return b.build()


# ---------------------------------------------------------------------------
# Metric-normalisation / G7 / G8 / real-MTR workspaces
# ---------------------------------------------------------------------------


def _fuzzy_workspace(metric_a: str, metric_b: str, value_a: str, value_b: str,
                     period: str = "FY2024") -> dict[str, Any]:
    """Two claims whose metric names are spelling variants (or distinct)."""
    pa = f"{metric_a}: {value_a} HK$ million."
    pb = f"{metric_b}: {value_b} HK$ thousand."
    b = WorkspaceBuilder().bond("B-EVAL-1")
    b.document("D-2023", "2023-08-31", [pa], period="2023")
    b.document("D-2024", "2024-08-31", [pb], period="2024")
    b.link("D-2023", "B-EVAL-1").link("D-2024", "B-EVAL-1")
    common = {"eventType": "PROCEEDS_ALLOCATION", "scope": "BOND",
              "scopeDescription": "whole bond", "basis": "REPORTED_ACTUAL"}
    b.claim("C-FZ-1", "D-2023", pa, eventDate="2023-06-30", reportingPeriod="FY2023",
            metricName=metric_a, valueRaw=value_a, unit="HK$ million", **common)
    b.claim("C-FZ-2", "D-2024", pb, eventDate="2024-06-30", reportingPeriod=period,
            metricName=metric_b, valueRaw=value_b, unit="HK$ thousand", **common)
    return b.build()


def ws_fuzzy_metric_join() -> dict[str, Any]:
    """Same metric, different spellings: must join one chain and fire G1."""
    return _fuzzy_workspace("Proceeds Allocated", "allocated_proceeds", "100", "120,000")


def ws_fuzzy_word_order_g6() -> dict[str, Any]:
    """Word-order variants of one metric reporting two values for one period."""
    pa = "Proceeds allocated: 100 HK$ million (preliminary)."
    pb = "allocated_proceeds: 150 HK$ million (restated)."
    b = WorkspaceBuilder().bond("B-EVAL-1")
    b.document("D-2024A", "2024-08-30", [pa], period="2024")
    b.document("D-2024B", "2024-11-30", [pb], period="2024")
    b.link("D-2024A", "B-EVAL-1").link("D-2024B", "B-EVAL-1")
    common = {"eventType": "PROCEEDS_ALLOCATION", "scope": "BOND",
              "scopeDescription": "whole bond", "basis": "REPORTED_ACTUAL",
              "reportingPeriod": "FY2024", "unit": "HK$ million",
              "eventDate": "2024-06-30"}
    b.claim("C-FZ-1", "D-2024A", pa, metricName="Proceeds allocated", valueRaw="100", **common)
    b.claim("C-FZ-2", "D-2024B", pb, metricName="allocated_proceeds", valueRaw="150", **common)
    return b.build()


def ws_distinct_metrics() -> dict[str, Any]:
    """Two genuinely different metrics in one period must never merge."""
    pa = "Proceeds allocated: 100 HK$ million."
    pb = "Total proceeds allocated: 150 HK$ million."
    b = WorkspaceBuilder().bond("B-EVAL-1")
    b.document("D-2024", "2024-08-30", [pa, pb], period="2024")
    b.link("D-2024", "B-EVAL-1")
    common = {"eventType": "PROCEEDS_ALLOCATION", "scope": "BOND",
              "scopeDescription": "whole bond", "basis": "REPORTED_ACTUAL",
              "reportingPeriod": "FY2024", "eventDate": "2024-06-30"}
    b.claim("C-DIST-1", "D-2024", pa, page=1, metricName="Proceeds allocated",
            valueRaw="100", unit="HK$ million", **common)
    b.claim("C-DIST-2", "D-2024", pb, page=2, metricName="Total proceeds allocated",
            valueRaw="150", unit="HK$ million", **common)
    return b.build()


def ws_commitment_gap(reported_value: str = "80") -> dict[str, Any]:
    """A COMMITMENT claim and a REPORTED_ACTUAL claim for the same period."""
    pc = "The issuer commits to allocating 100 HK$ million to solar projects in FY2025."
    pr = f"Proceeds allocated to solar projects in FY2025: {reported_value} HK$ million (reported actual)."
    b = WorkspaceBuilder().bond("B-EVAL-1")
    b.document("D-PLAN", "2025-01-31", [pc], period="2025", doc_type="FRAMEWORK")
    b.document("D-ACTUAL", "2025-08-31", [pr], period="2025")
    b.link("D-PLAN", "B-EVAL-1").link("D-ACTUAL", "B-EVAL-1")
    common = {"eventType": "PROCEEDS_ALLOCATION", "scope": "PROJECT",
              "scopeDescription": "solar projects", "unit": "HK$ million",
              "metricName": "Proceeds allocated to solar projects",
              "eventDate": "2025-06-30", "reportingPeriod": "FY2025"}
    b.claim("C-COMMIT", "D-PLAN", pc, basis="COMMITMENT", valueRaw="100", **common)
    b.claim("C-ACTUAL", "D-ACTUAL", pr, basis="REPORTED_ACTUAL", valueRaw=reported_value, **common)
    return b.build()


def ws_quote_mismatch() -> dict[str, Any]:
    """One evidence quote deliberately changed after capture (G7 probe)."""
    page = "Employee headcount: 10 people."
    b = WorkspaceBuilder().bond("B-EVAL-1")
    b.document("D-2024", "2024-08-31", [page], period="2024").link("D-2024", "B-EVAL-1")
    b.claim("C-QV-1", "D-2024", page, eventDate="2024-06-30", reportingPeriod="FY2024",
            metricName="Employee headcount", valueRaw="10", unit="people")
    ws = b.build()
    ws["evidence"][0]["quote"] = "This sentence never occurs on the cited page."
    return ws


# Real-document quotes verified against the actual MTR Sustainable Finance
# Report 2024 PDF (PyMuPDF + the app's pdf.js extraction; see
# demo_claims_candidates.md section 4.3). Page text below is trimmed to the
# verified sentences; the quotes themselves are verbatim real-source text.

MTR_GHG_QUOTE = (
    "Total GHG Emission from railway operation (including fuel consumption, "
    "refrigerants, purchased electricity and water consumption) in 2024 was "
    "881,474,236 kgCO2e (903,722,000 kgCO2e in 2023)."
)
MTR_PKM_QUOTE = (
    "The Total Passenger-km travelled on MTR Heavy Rail system in 2024 was "
    "19,601,961,573 (18,770,795,518 in 2023)."
)
MTR_ALLOC_QUOTE = (
    "The sustainable finance proceeds under the Sustainable Finance Framework "
    "allocated HKD29.1 billion to Eligible Investments projects as given in TABLE 2."
)
MTR_TOTAL_QUOTE = (
    "Total Sustainable Finance under the Sustainable Finance Framework "
    "(for Eligible Investments) HKD 29,075,744,705"
)
MTR_ANNEX_QUOTE = "2024 MTRGB_CNY_340920 HK0001055620 MTR Corporation Limited 20 Sep 2034"


def _mtr_builder() -> WorkspaceBuilder:
    return (
        WorkspaceBuilder(issuer_id="I-MTR", issuer_name="MTR Corporation Limited")
        .bond("B-MTR-2034", name="MTRGB_CNY_340920 — CNY 3,000,000,000 2.75% Green Fixed Rate Notes due 2034",
              isin="HK0001055620")
    )


def ws_real_mtr_claims() -> dict[str, Any]:
    """Real MTR page-10 claims C1-C4: expect exactly one G5 (undated report)."""
    b = _mtr_builder()
    b.document(
        "D-MTR-RPT", None,
        [MTR_GHG_QUOTE, MTR_PKM_QUOTE, MTR_ANNEX_QUOTE],
        title="MTR Sustainable Finance Report 2024", doc_type="COMBINED_REPORT", period="2024",
    )
    b.document(
        "D-MTR-NOTICE", "2024-09-20",
        ["Hong Kong, 20 September 2024"],
        title="Notice of Listing — CNY3,000,000,000 2.75% Green Fixed Rate Notes due 2034",
        doc_type="LISTING_EVIDENCE", period="",
    )
    b.link("D-MTR-RPT", "B-MTR-2034")
    b.link("D-MTR-NOTICE", "B-MTR-2034", relationship="TERMS_FOR")
    issuer_scope = {"scope": "ISSUER", "basis": "REPORTED_ACTUAL",
                    "eventType": "REPORTING_EVIDENCE"}
    b.claim("C-MTR-C1", "D-MTR-RPT", MTR_GHG_QUOTE, page=1, bond_id="B-MTR-2034",
            eventDate="2023-12-31", reportingPeriod="2023",
            metricName="Total GHG emissions from railway operation",
            valueRaw="903,722,000", unit="kgCO2e", **issuer_scope)
    b.claim("C-MTR-C2", "D-MTR-RPT", MTR_GHG_QUOTE, page=1, bond_id="B-MTR-2034",
            eventDate="2024-12-31", reportingPeriod="2024",
            metricName="Total GHG emissions from railway operation",
            valueRaw="881,474,236", unit="kgCO2e", **issuer_scope)
    b.claim("C-MTR-C3", "D-MTR-RPT", MTR_PKM_QUOTE, page=2, bond_id="B-MTR-2034",
            eventDate="2023-12-31", reportingPeriod="2023",
            metricName="Total passenger-km travelled on MTR Heavy Rail system",
            valueRaw="18,770,795,518", unit="passenger-km", **issuer_scope)
    b.claim("C-MTR-C4", "D-MTR-RPT", MTR_PKM_QUOTE, page=2, bond_id="B-MTR-2034",
            eventDate="2024-12-31", reportingPeriod="2024",
            metricName="Total passenger-km travelled on MTR Heavy Rail system",
            valueRaw="19,601,961,573", unit="passenger-km", **issuer_scope)
    return b.build()


def ws_real_mtr_rounding() -> dict[str, Any]:
    """Real MTR narrative-vs-table pair A1/A2: G1 unit change + G6 + G5.

    The two figures agree up to rounding (HKD 29.1 billion vs HKD 29,075,744,705),
    so this is a precision/unit mismatch flagged for human review — the demo
    caption in demo_claims_candidates.md section 2.4 says exactly that.
    """
    b = _mtr_builder()
    b.document(
        "D-MTR-RPT", None,
        ["Sustainable Finance Report 2024", MTR_ALLOC_QUOTE, MTR_TOTAL_QUOTE, MTR_ANNEX_QUOTE],
        title="MTR Sustainable Finance Report 2024", doc_type="COMBINED_REPORT", period="2024",
    )
    b.link("D-MTR-RPT", "B-MTR-2034")
    common = {"scope": "PORTFOLIO", "eventType": "PROCEEDS_ALLOCATION",
              "basis": "REPORTED_ACTUAL", "bond_id": "B-MTR-2034",
              "metricName": "Sustainable finance proceeds allocated to Eligible Investments",
              "eventDate": "2024-12-31", "reportingPeriod": "2024"}
    b.claim("C-MTR-A1", "D-MTR-RPT", MTR_ALLOC_QUOTE, page=2, valueRaw="29.1",
            unit="HKD billion",
            scopeDescription="framework proceeds to Eligible Investments projects", **common)
    b.claim("C-MTR-A2", "D-MTR-RPT", MTR_TOTAL_QUOTE, page=3, valueRaw="29,075,744,705",
            unit="HKD",
            scopeDescription="framework proceeds to Eligible Investments projects", **common)
    return b.build()


# ---------------------------------------------------------------------------
# Expectation / matching helpers
# ---------------------------------------------------------------------------


def exp(
    rule: str,
    claim_ids: list[str],
    *,
    id: str | None = None,
    status: str | None = None,
    alert: str | None = None,
    evidence_ids: list[str] | None = None,
    reason_contains: list[str] | None = None,
    next_action_contains: list[str] | None = None,
) -> dict[str, Any]:
    return {
        "rule": rule,
        "claimIds": list(claim_ids),
        "id": id,
        "status": status,
        "alert": alert,
        "evidenceIds": list(evidence_ids) if evidence_ids is not None else None,
        "reasonContains": list(reason_contains or []),
        "nextActionContains": list(next_action_contains or []),
    }


def rule_of(finding: dict[str, Any]) -> str:
    parts = str(finding.get("id", "")).split("-")
    return parts[1] if len(parts) > 1 else ""


def human_expected(expected: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "rule": e["rule"],
            "claimIds": e["claimIds"],
            **({k: e[k] for k in ("id", "status", "alert", "evidenceIds") if e.get(k) is not None}),
            **({"reasonContains": e["reasonContains"]} if e.get("reasonContains") else {}),
        }
        for e in expected
    ]


def finding_summary(finding: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": finding.get("id"),
        "rule": rule_of(finding),
        "claimIds": finding.get("claimIds"),
        "evidenceIds": finding.get("evidenceIds"),
        "status": finding.get("status"),
        "alertDecision": finding.get("alertDecision"),
        "reason": finding.get("reason"),
    }


# G9 is informational: it reports a period-over-period change (alert NO) and
# must never be counted as a false positive or a contradiction alert.
INFORMATIONAL_RULES = {"G9"}


def match_findings(
    actual: list[dict[str, Any]], expected: list[dict[str, Any]]
) -> tuple[list[tuple[int, int]], list[int], list[int]]:
    """One-to-one match: rule id prefix + claim set (and exact id when given)."""
    used: set[int] = set()
    matches: list[tuple[int, int]] = []
    for ai, finding in enumerate(actual):
        for ei, expected_finding in enumerate(expected):
            if ei in used:
                continue
            if rule_of(finding) != expected_finding["rule"]:
                continue
            if set(finding.get("claimIds") or []) != set(expected_finding["claimIds"]):
                continue
            if expected_finding.get("id") is not None and finding.get("id") != expected_finding["id"]:
                continue
            matches.append((ai, ei))
            used.add(ei)
            break
    matched_actual = {ai for ai, _ in matches}
    false_positives = [
        i
        for i, finding in enumerate(actual)
        if i not in matched_actual and rule_of(finding) not in INFORMATIONAL_RULES
    ]
    false_negatives = [i for i in range(len(expected)) if i not in used]
    return matches, false_positives, false_negatives


def check_expected(finding: dict[str, Any], expected: dict[str, Any]) -> list[str]:
    failures: list[str] = []
    fid = finding.get("id")
    if expected.get("id") is not None and fid != expected["id"]:
        failures.append(f"expected id {expected['id']!r}, got {fid!r}")
    if expected.get("status") is not None and finding.get("status") != expected["status"]:
        failures.append(f"expected status {expected['status']!r}, got {finding.get('status')!r}")
    if expected.get("alert") is not None and finding.get("alertDecision") != expected["alert"]:
        failures.append(
            f"expected alertDecision {expected['alert']!r}, got {finding.get('alertDecision')!r}"
        )
    if expected.get("evidenceIds") is not None:
        if set(finding.get("evidenceIds") or []) != set(expected["evidenceIds"]):
            failures.append(
                f"expected evidenceIds {sorted(expected['evidenceIds'])}, got {finding.get('evidenceIds')}"
            )
    reason = str(finding.get("reason") or "")
    for needle in expected.get("reasonContains") or []:
        if needle not in reason:
            failures.append(f"reason does not contain {needle!r}")
    next_action = str(finding.get("nextAction") or "")
    for needle in expected.get("nextActionContains") or []:
        if needle not in next_action:
            failures.append(f"nextAction does not contain {needle!r}")
    return failures


def contract_failures(result: dict[str, Any], request: dict[str, Any]) -> list[str]:
    failures: list[str] = []
    workspace = request["workspace"]
    claims = {c["id"]: c for c in workspace["claims"]}
    evidence = {e["id"]: e for e in workspace["evidence"]}
    if result.get("contractVersion") != CONTRACT_VERSION:
        failures.append(f"contractVersion echo {result.get('contractVersion')!r}")
    if result.get("requestId") != request["requestId"]:
        failures.append(f"requestId echo {result.get('requestId')!r} != {request['requestId']!r}")
    findings = result.get("findings")
    if not isinstance(findings, list):
        return failures + ["findings is not a list"]
    ids = [f.get("id") for f in findings]
    if len(ids) != len(set(ids)):
        failures.append(f"duplicate finding ids: {ids}")
    for f in findings:
        fid = f.get("id", "?")
        if f.get("status") not in ALLOWED_STATUSES:
            failures.append(f"{fid}: status {f.get('status')!r} outside allowed enum")
        if f.get("alertDecision") not in ALLOWED_ALERTS:
            failures.append(f"{fid}: alertDecision {f.get('alertDecision')!r} outside allowed enum")
        if not isinstance(f.get("reason"), str) or not f["reason"].strip():
            failures.append(f"{fid}: reason missing/empty")
        if not isinstance(f.get("nextAction"), str) or not f["nextAction"].strip():
            failures.append(f"{fid}: nextAction missing/empty")
        cids = f.get("claimIds")
        eids = f.get("evidenceIds")
        if not isinstance(cids, list) or not cids:
            failures.append(f"{fid}: claimIds missing/empty")
            cids = []
        if not isinstance(eids, list):
            failures.append(f"{fid}: evidenceIds is not a list")
            eids = []
        if len(cids) != len(set(cids)):
            failures.append(f"{fid}: duplicate claimIds")
        if len(eids) != len(set(eids)):
            failures.append(f"{fid}: duplicate evidenceIds")
        known_cids = [cid for cid in cids if cid in claims]
        for cid in cids:
            if cid not in claims:
                failures.append(f"{fid}: claimId {cid!r} not in workspace")
        for eid in eids:
            if eid not in evidence:
                failures.append(f"{fid}: evidenceId {eid!r} not in workspace")
                continue
            if not any(eid in claims[cid].get("evidenceIds", []) for cid in known_cids):
                failures.append(f"{fid}: evidenceId {eid!r} is not linked to any cited claim")
            owners = [cid for cid in known_cids if eid in claims[cid].get("evidenceIds", [])]
            if owners and evidence[eid].get("documentId") != claims[owners[0]].get("documentId"):
                failures.append(f"{fid}: evidenceId {eid!r} document differs from cited claim document")
    engine = result.get("engine")
    if not isinstance(engine, dict):
        failures.append("engine missing/not an object")
    else:
        if engine.get("name") != "verigreen-graph":
            failures.append(f"engine.name {engine.get('name')!r}")
        if engine.get("graphSchema") != "sentinel-graph-v1":
            failures.append(f"engine.graphSchema {engine.get('graphSchema')!r}")
        if engine.get("domainRules") != DOMAIN_RULES:
            failures.append(f"engine.domainRules {engine.get('domainRules')!r}")
        replay = str(request.get("requestId") or "").startswith("run-dev-replay-")
        expected_generic_applied = not replay
        if engine.get("genericApplied") is not expected_generic_applied:
            failures.append(
                f"engine.genericApplied {engine.get('genericApplied')!r}, expected {expected_generic_applied}"
            )
        expected_generic_rules = [] if replay else GENERIC_RULES
        if engine.get("genericRules") != expected_generic_rules:
            failures.append(
                f"engine.genericRules {engine.get('genericRules')!r}, expected {expected_generic_rules}"
            )
        if not isinstance(engine.get("graphNodes"), int) or engine.get("graphNodes", 0) <= 0:
            failures.append(f"engine.graphNodes {engine.get('graphNodes')!r}")
        if not isinstance(engine.get("graphEdges"), int) or engine.get("graphEdges", 0) <= 0:
            failures.append(f"engine.graphEdges {engine.get('graphEdges')!r}")
    return failures


def trace_covered(finding: dict[str, Any], workspace: dict[str, Any]) -> bool:
    claims = {c["id"]: set(c.get("evidenceIds") or []) for c in workspace["claims"]}
    evidence_ids = {e["id"] for e in workspace["evidence"]}
    cids = finding.get("claimIds") or []
    eids = finding.get("evidenceIds") or []
    if not cids or any(cid not in claims for cid in cids):
        return False
    allowed = set().union(*(claims[cid] for cid in cids))
    for eid in eids:
        if eid not in evidence_ids or eid not in allowed:
            return False
    return True


# ---------------------------------------------------------------------------
# Suite runner
# ---------------------------------------------------------------------------


class EvaluationSuite:
    def __init__(self) -> None:
        self.cases: list[dict[str, Any]] = []
        self.analysis_runs: list[dict[str, Any]] = []
        self.invalid_payloads: list[dict[str, Any]] = []
        self.determinism_checks: list[dict[str, Any]] = []
        self.probes: list[dict[str, Any]] = []

    def _new_case(self, name: str, family: str, description: str, kind: str) -> dict[str, Any]:
        if any(case["name"] == name for case in self.cases):
            raise ValueError(f"duplicate case name {name!r}")
        case = {
            "name": name,
            "family": family,
            "description": description,
            "kind": kind,
            "pass": False,
            "failures": [],
            "expected": None,
            "actual": None,
        }
        self.cases.append(case)
        return case

    def valid_case(
        self,
        name: str,
        family: str,
        description: str,
        runs: list[dict[str, Any]],
        extra_checks: Callable[[dict[str, Any]], list[tuple[bool, str]]] | None = None,
    ) -> bool:
        case = self._new_case(name, family, description, "analysis")
        failures: list[str] = []
        expected_summary: list[dict[str, Any]] = []
        actual_summary: list[dict[str, Any]] = []
        results_by_label: dict[str, dict[str, Any]] = {}

        for run in runs:
            label = run.get("label", "default")
            request = run["request"]
            expected = list(run.get("expected", []))
            post_count = int(run.get("postCount", 1))
            expected_summary.append(
                {
                    "label": label,
                    "requestId": request.get("requestId"),
                    "expectedHttpStatus": 200,
                    "expectedFindings": human_expected(expected),
                    "postCount": post_count,
                }
            )
            responses = [CLIENT.post("/analyze", json=request) for _ in range(post_count)]
            response = responses[0]
            summary: dict[str, Any] = {
                "label": label,
                "requestId": request.get("requestId"),
                "httpStatus": response.status_code,
            }
            actual_summary.append(summary)

            if post_count > 1:
                identical = all(r.content == response.content for r in responses[1:])
                digest = hashlib.sha256(response.content).hexdigest()
                summary["repeatCount"] = post_count
                summary["repeatedResponsesByteIdentical"] = identical
                summary["responseSha256"] = digest
                self.determinism_checks.append(
                    {"case": name, "label": label, "repeatCount": post_count, "identical": identical, "sha256": digest}
                )
                if not identical:
                    failures.append(f"[{label}] {post_count} identical requests returned different bytes")

            if response.status_code != 200:
                failures.append(
                    f"[{label}] expected HTTP 200, got {response.status_code}: {response.text[:200]}"
                )
                self.analysis_runs.append(
                    {"case": name, "family": family, "label": label, "request": request,
                     "expected": expected, "findings": None, "matches": [], "fp": [], "fn": list(range(len(expected)))}
                )
                continue
            try:
                result = response.json()
            except Exception as exc:  # pragma: no cover - defensive
                failures.append(f"[{label}] response is not valid JSON: {exc}")
                continue

            if not isinstance(result, dict):
                failures.append(f"[{label}] response JSON is not an object: {type(result).__name__}")
                self.analysis_runs.append(
                    {"case": name, "family": family, "label": label, "request": request,
                     "expected": expected, "findings": None, "matches": [], "fp": [], "fn": list(range(len(expected)))}
                )
                continue
            summary["engine"] = result.get("engine")
            findings = result.get("findings")
            if not isinstance(findings, list):
                failures.append(f"[{label}] findings is not a list")
                findings = []
            findings = [f for f in findings if isinstance(f, dict)]

            for message in contract_failures(result, request):
                failures.append(f"[{label}] contract: {message}")

            matches, fp, fn = match_findings(findings, expected)
            summary["findings"] = [finding_summary(f) for f in findings]
            summary["matchedExpectedCount"] = len(matches)
            summary["expectedCount"] = len(expected)
            for ai, ei in matches:
                for message in check_expected(findings[ai], expected[ei]):
                    failures.append(f"[{label}] finding {findings[ai].get('id')}: {message}")
            for i in fp:
                failures.append(
                    f"[{label}] unexpected finding: {json.dumps(finding_summary(findings[i]), ensure_ascii=False)}"
                )
            for i in fn:
                failures.append(
                    f"[{label}] missing expected finding: {json.dumps(human_expected([expected[i]])[0], ensure_ascii=False)}"
                )

            self.analysis_runs.append(
                {"case": name, "family": family, "label": label, "request": request,
                 "expected": expected, "findings": findings, "matches": matches, "fp": fp, "fn": fn}
            )
            results_by_label[label] = {
                "response": response, "result": result, "findings": findings,
                "expected": expected, "summary": summary, "request": request,
            }

        if extra_checks is not None:
            try:
                extra_results = extra_checks(results_by_label)
            except Exception as exc:  # extra checks need a 200 response for every run
                failures.append(f"extra checks could not run: {type(exc).__name__}: {exc}")
                extra_results = []
            for ok, message in extra_results:
                if not ok:
                    failures.append(message)

        case["expected"] = expected_summary
        case["actual"] = actual_summary
        case["failures"] = failures
        case["pass"] = not failures
        return case["pass"]

    def invalid_case(
        self,
        name: str,
        family: str,
        description: str,
        *,
        json_body: Any = None,
        has_json_body: bool = True,
        content: bytes | None = None,
        headers: dict[str, str] | None = None,
        expected_statuses: tuple[int, ...] = (422,),
        request_id: str | None = None,
        violation: str = "",
    ) -> bool:
        case = self._new_case(name, family, description, "invalid_payload")
        case["expected"] = {
            "httpStatus": list(expected_statuses),
            "rejected": True,
            "violation": violation,
        }
        if has_json_body:
            response = CLIENT.post("/analyze", json=json_body)
        else:
            response = CLIENT.post(
                "/analyze", content=content, headers=headers or {"content-type": "application/json"}
            )
        status = response.status_code
        rejected = 400 <= status < 500
        self.invalid_payloads.append(
            {"case": name, "httpStatus": status, "rejected": rejected, "violation": violation}
        )
        failures: list[str] = []
        if status not in expected_statuses:
            failures.append(f"expected HTTP {expected_statuses}, got {status}: {response.text[:200]}")
        if not rejected:
            failures.append(f"invalid payload was not rejected with 4xx (got {status})")
        try:
            body: Any = response.json()
        except Exception:
            body = response.text[:300]
        case["actual"] = {
            "httpStatus": status,
            "rejected": rejected,
            "body": body,
            **({"requestId": request_id} if request_id is not None else {}),
        }
        case["failures"] = failures
        case["pass"] = not failures
        return case["pass"]

    def probe(self, name: str, description: str, request: dict[str, Any]) -> dict[str, Any]:
        """Informational probe outside the case counts; still uses the live app."""
        response = CLIENT.post("/analyze", json=request)
        try:
            body: Any = response.json()
        except Exception:
            body = response.text[:300]
        findings = body.get("findings", []) if isinstance(body, dict) else []
        probe = {
            "name": name,
            "description": description,
            "httpStatus": response.status_code,
            "findings": [finding_summary(f) for f in findings if isinstance(f, dict)],
        }
        self.probes.append(probe)
        return probe


# ---------------------------------------------------------------------------
# Expected-finding bundles for the multi-finding workspaces
# ---------------------------------------------------------------------------


def rich_expected() -> list[dict[str, Any]]:
    return [
        exp("G1", ["C-RICH-4", "C-RICH-2"], id="F-G1-B-RICH-1-1", status="UNVERIFIED",
            alert="NEEDS_REVIEW", evidence_ids=["EV-C-RICH-4", "EV-C-RICH-2"],
            reason_contains=['đổi từ "HK$ million" sang "HK$ thousand" giữa 2023-06-30 và 2024-06-30']),
        exp("G2", ["C-RICH-3", "C-RICH-5"], id="F-G2-B-RICH-1-1", status="UNVERIFIED",
            alert="NEEDS_REVIEW", evidence_ids=["EV-C-RICH-3", "EV-C-RICH-5"],
            reason_contains=["nhiều phạm vi: BOND, PROJECT"]),
        exp("G3", ["C-RICH-4", "C-RICH-2"], id="F-G3-B-RICH-1-1", status="SUPPORTED",
            alert="NO", evidence_ids=["EV-C-RICH-4", "EV-C-RICH-2"],
            reason_contains=['đổi từ REPORTED_ACTUAL sang ESTIMATE giữa 2023-06-30 và 2024-06-30']),
        exp("G5", ["C-RICH-3"], id="F-G5-B-RICH-1-1", status="UNVERIFIED", alert="NEEDS_REVIEW",
            evidence_ids=["EV-C-RICH-3"],
            reason_contains=["các claim C-RICH-3 (bond B-RICH-1)"]),
        exp("G6", ["C-RICH-1", "C-RICH-4"], id="F-G6-B-RICH-1-1", status="UNVERIFIED",
            alert="NEEDS_REVIEW", evidence_ids=["EV-C-RICH-1", "EV-C-RICH-4"],
            reason_contains=["cùng kỳ FY2023", "100 HK$ million", "150 HK$ million"]),
    ]


def mixed_live_expected() -> list[dict[str, Any]]:
    return [
        exp("R2", ["C-R2-1", "C-R2-2"], id="F-R2-B-MIX-1", status="SUPPORTED", alert="NO",
            evidence_ids=["EV-C-R2-1", "EV-C-R2-2"],
            reason_contains=["6,051 → 6,177 HK$ million", "+126 (+2.1%)", "Không cộng số của lô khác."]),
        exp("G6", ["C-G6-1", "C-G6-2"], id="F-G6-B-MIX-1-1", status="UNVERIFIED", alert="NEEDS_REVIEW",
            evidence_ids=["EV-C-G6-1", "EV-C-G6-2"],
            reason_contains=["cùng kỳ FY2024", "150 HK$ million", "155 HK$ million"]),
    ]


def mixed_replay_expected() -> list[dict[str, Any]]:
    return [mixed_live_expected()[0]]


# ---------------------------------------------------------------------------
# Case definitions
# ---------------------------------------------------------------------------


def build_cases(suite: EvaluationSuite) -> None:
    # ---- domain_findings (R1-R4) -----------------------------------------
    suite.valid_case(
        "r2_increase_6051_to_6177", "domain_findings",
        "AAHK-like T2 Concourse allocation rises 6,051 -> 6,177 HK$ million across dated reports; "
        "expect F-R2 SUPPORTED / NO with the +126 (+2.1%) reason.",
        [{"label": "live", "request": make_request(ws_r2(), "run-eval-r2-inc"), "expected": [
            exp("R2", ["C-R2-1", "C-R2-2"], id="F-R2-B-EVAL-1", status="SUPPORTED", alert="NO",
                evidence_ids=["EV-C-R2-1", "EV-C-R2-2"],
                reason_contains=["6,051 → 6,177 HK$ million", "+126 (+2.1%)",
                                 "từ 2024-03-31 đến 2025-03-31"]),
        ]}],
    )
    suite.valid_case(
        "r2_decrease_needs_review", "domain_findings",
        "T2 Concourse allocation falls 6,177 -> 6,051 HK$ million; a decrease is UNVERIFIED / NEEDS_REVIEW.",
        [{"label": "live", "request": make_request(ws_r2("6177", "6051"), "run-eval-r2-dec"), "expected": [
            exp("R2", ["C-R2-1", "C-R2-2"], id="F-R2-B-EVAL-1", status="UNVERIFIED",
                alert="NEEDS_REVIEW", evidence_ids=["EV-C-R2-1", "EV-C-R2-2"],
                reason_contains=["6,177 → 6,051 HK$ million", "giảm -126 (-2%)",
                                 "từ 2024-03-31 đến 2025-03-31"]),
        ]}],
    )
    suite.valid_case(
        "r1_allocation_status_change", "domain_findings",
        "Allocation status moves Partially allocated -> Fully allocated across two periods; expect F-R1 SUPPORTED / NO.",
        [{"label": "live", "request": make_request(ws_r1(), "run-eval-r1"), "expected": [
            exp("R1", ["C-R1-1", "C-R1-2"], id="F-R1-B-EVAL-1", status="SUPPORTED", alert="NO",
                evidence_ids=["EV-C-R1-1", "EV-C-R1-2"],
                reason_contains=["Partially allocated (tại 2024-06-30) sang Fully allocated (tại 2025-06-30)",
                                 "không phải mâu thuẫn"]),
        ]}],
    )
    suite.valid_case(
        "r3_emissions_drop_flat_energy", "domain_findings",
        "Estimated emissions fall 5,000 -> 4,000 tCO2e/year while estimated energy stays at 12,000 MWh.",
        [{"label": "live", "request": make_request(ws_r3(), "run-eval-r3"), "expected": [
            exp("R3", ["C-R3-E1", "C-R3-E2", "C-R3-M1", "C-R3-M2"], id="F-R3-B-EVAL-1",
                status="SUPPORTED", alert="NO",
                evidence_ids=["EV-C-R3-E1", "EV-C-R3-E2", "EV-C-R3-M1", "EV-C-R3-M2"],
                reason_contains=["12,000 MWh", "5,000 → 4,000 tCO2e/year (-1,000, -20%)",
                                 "từ 2024-06-30 đến 2025-06-30"]),
        ]}],
    )
    suite.valid_case(
        "r4_missing_latest_financing_ratio", "domain_findings",
        "Financing-ratio claim is dated 2024-06-30 but allocation runs to 2025-06-30; expect F-R4 UNVERIFIED / NEEDS_REVIEW.",
        [{"label": "live", "request": make_request(ws_r4(), "run-eval-r4"), "expected": [
            exp("R4", ["C-R4-FIN", "C-R4-ALLOC"], id="F-R4-B-EVAL-1", status="UNVERIFIED",
                alert="NEEDS_REVIEW", evidence_ids=["EV-C-R4-FIN", "EV-C-R4-ALLOC"],
                reason_contains=["2024-06-30 (45)", "cập nhật đến 2025-06-30", "tỷ lệ ở kỳ 2025-06-30"]),
        ]}],
    )

    # ---- generic_findings (G1-G3, G5, G6) --------------------------------
    suite.valid_case(
        "g1_unit_change", "generic_findings",
        "Consecutive claims of one metric switch HK$ million -> HK$ thousand; expect G1 UNVERIFIED / NEEDS_REVIEW.",
        [{"label": "live", "request": make_request(ws_g1(), "run-eval-g1"), "expected": [
            exp("G1", ["C-G1-1", "C-G1-2"], id="F-G1-B-EVAL-1-1", status="UNVERIFIED",
                alert="NEEDS_REVIEW", evidence_ids=["EV-C-G1-1", "EV-C-G1-2"],
                reason_contains=['đổi từ "HK$ million" sang "HK$ thousand" giữa 2023-06-30 và 2024-06-30']),
        ]}],
    )
    suite.valid_case(
        "g2_scope_change", "generic_findings",
        "Community investment appears under PROJECT and BOND scopes for the same bond; expect G2 UNVERIFIED / NEEDS_REVIEW.",
        [{"label": "live", "request": make_request(ws_g2(), "run-eval-g2"), "expected": [
            exp("G2", ["C-G2-1", "C-G2-2"], id="F-G2-B-EVAL-1-1", status="UNVERIFIED",
                alert="NEEDS_REVIEW", evidence_ids=["EV-C-G2-1", "EV-C-G2-2"],
                reason_contains=['Metric "Community investment" của bond B-EVAL-1 xuất hiện ở nhiều phạm vi: BOND, PROJECT.']),
        ]}],
    )
    suite.valid_case(
        "g3_basis_change", "generic_findings",
        "Consecutive claims change basis ESTIMATE -> REPORTED_ACTUAL; expect G3 SUPPORTED / NO.",
        [{"label": "live", "request": make_request(ws_g3(), "run-eval-g3"), "expected": [
            exp("G3", ["C-G3-1", "C-G3-2"], id="F-G3-B-EVAL-1-1", status="SUPPORTED", alert="NO",
                evidence_ids=["EV-C-G3-1", "EV-C-G3-2"],
                reason_contains=['đổi từ ESTIMATE sang REPORTED_ACTUAL giữa 2024-06-30 và 2025-06-30']),
        ]}],
    )
    suite.valid_case(
        "g6_same_period_contradiction", "generic_findings",
        "Preliminary and restated reports show 150 vs 155 for one period; expect G6 UNVERIFIED / NEEDS_REVIEW.",
        [{"label": "live", "request": make_request(ws_g6(), "run-eval-g6"), "expected": [
            exp("G6", ["C-G6-1", "C-G6-2"], id="F-G6-B-EVAL-1-1", status="UNVERIFIED",
                alert="NEEDS_REVIEW", evidence_ids=["EV-C-G6-1", "EV-C-G6-2"],
                reason_contains=["cùng kỳ FY2024", "150 HK$ million", "155 HK$ million"]),
        ]}],
    )

    def rich_extra(first: dict[str, Any]) -> list[tuple[bool, str]]:
        findings = first["rich-live"]["findings"]
        rules = {rule_of(f) for f in findings}
        return [
            (rules == {"G1", "G2", "G3", "G5", "G6"}, f"rich workspace rules should be exactly G1,G2,G3,G5,G6; got {sorted(rules)}"),
            ("G4" not in rules, "G4 must not fire on a schema-valid workspace"),
            (not any(rule_of(f).startswith("R") for f in findings), "no domain rule should fire on the rich workspace"),
        ]

    suite.valid_case(
        "rich_workspace_live_fires_G1_G2_G3_G5_G6", "generic_findings",
        "Non-AAHK workspace with a chain, a basis change, a scope clash, an undated document and a same-period "
        "discrepancy across pages fires exactly G1, G2, G3, G5, G6 with stable ids and verdicts.",
        [{"label": "rich-live", "request": make_request(ws_rich(), "run-live-eval-rich"), "expected": rich_expected()}],
        rich_extra,
    )

    # ---- negative_no_finding ---------------------------------------------
    suite.valid_case(
        "r2_same_value_two_periods_no_finding", "negative_no_finding",
        "T2 Concourse metric is identical (6,051) in two periods; no change finding may be produced.",
        [{"label": "live", "request": make_request(ws_negative_same_value(), "run-eval-neg-same"), "expected": []}],
    )
    suite.valid_case(
        "unrelated_metric_change_no_findings", "negative_no_finding",
        "Unrelated metric changes 1,200 -> 1,800 hours across periods; no domain or generic rule applies.",
        [{"label": "live", "request": make_request(ws_negative_unrelated(), "run-eval-neg-unrelated"), "expected": []}],
    )
    suite.valid_case(
        "identical_same_period_duplicates_no_g6", "negative_no_finding",
        "Two same-period claims report the identical value 150; G6 must not treat duplicates as a contradiction.",
        [{"label": "live", "request": make_request(ws_negative_identical_duplicate(), "run-eval-neg-dup"), "expected": []}],
    )

    # ---- replay_determinism ----------------------------------------------
    def replay_extra(first: dict[str, Any]) -> list[tuple[bool, str]]:
        live = first["live-mixed"]["result"]
        replay = first["replay-mixed"]["result"]
        live_r = [f for f in live["findings"] if rule_of(f).startswith("R")]
        replay_rules = [rule_of(f) for f in replay["findings"]]
        return [
            (live["engine"].get("genericApplied") is True and replay["engine"].get("genericApplied") is False,
             "live request must apply generic rules; replay request must skip them"),
            (replay["engine"].get("genericRules") == [],
             f"replay engine.genericRules must be [], got {replay['engine'].get('genericRules')}"),
            (len(replay_rules) == 1 and all(r.startswith("R") for r in replay_rules),
             f"replay findings must be R-rule only, got {replay_rules}"),
            (live_r == replay["findings"],
             "replay findings must equal the live R-rule subset (pinned domain output)"),
        ]

    suite.valid_case(
        "replay_id_skips_generic_keeps_domain", "replay_determinism",
        "Same mixed workspace: live request returns R2 + G6; requestId prefixed run-dev-replay- returns only R2 "
        "with engine.genericApplied=false and identical repeated bytes.",
        [
            {"label": "live-mixed", "request": make_request(ws_mixed(), "run-live-eval-mixed"),
             "expected": mixed_live_expected()},
            {"label": "replay-mixed", "request": make_request(ws_mixed(), "run-dev-replay-eval-mixed"),
             "expected": mixed_replay_expected(), "postCount": 2},
        ],
        replay_extra,
    )

    def determinism_extra(first: dict[str, Any]) -> list[tuple[bool, str]]:
        entry = first["rich-live-3x"]
        return [
            (len(entry["findings"]) == 5, f"determinism probe expected 5 findings, got {len(entry['findings'])}"),
            (entry["summary"].get("repeatedResponsesByteIdentical") is True,
             "three identical live requests must return byte-identical responses"),
        ]

    suite.valid_case(
        "repeated_live_requests_byte_identical", "replay_determinism",
        "The rich live workspace is posted three times with the same request; raw response bytes and findings "
        "must be identical.",
        [{"label": "rich-live-3x", "request": make_request(ws_rich(), "run-live-eval-determinism"),
          "expected": rich_expected(), "postCount": 3}],
        determinism_extra,
    )

    # ---- multi_bond_isolation --------------------------------------------
    suite.valid_case(
        "same_metric_period_two_bonds_no_g6", "multi_bond_isolation",
        "Two bonds of the same issuer report the same metric and period with different values (100 vs 200); "
        "they must not be merged into one G6 contradiction.",
        [{"label": "two-bonds-same-period",
          "request": make_request(ws_multi_bond_same_period(), "run-eval-mb-nog6"), "expected": []}],
    )

    def multi_bond_r2_extra(first: dict[str, Any]) -> list[tuple[bool, str]]:
        findings = first["two-bonds-r2"]["findings"]
        group_a, group_b = {"C-A1", "C-A2"}, {"C-B1", "C-B2"}
        checks: list[tuple[bool, str]] = []
        for finding in findings:
            cids = set(finding.get("claimIds") or [])
            if not (cids <= group_a or cids <= group_b):
                checks.append((False, f"finding {finding.get('id')} mixes claims across bonds: {sorted(cids)}"))
        rule_counts: dict[str, int] = {}
        for finding in findings:
            rule_counts[rule_of(finding)] = rule_counts.get(rule_of(finding), 0) + 1
        checks.append((rule_counts == {"R2": 2},
                       f"expected exactly two R2 findings, got {rule_counts}"))
        return checks or [(True, "")]

    suite.valid_case(
        "per_bond_r2_chains_not_merged", "multi_bond_isolation",
        "Bond A (6,051 -> 6,177) and Bond B (300 -> 250) each have their own T2 Concourse chain in the same "
        "periods; expect two separate F-R2 findings, each citing only its own claims, with no G6.",
        [{"label": "two-bonds-r2", "request": make_request(ws_multi_bond_r2(), "run-eval-mb-r2"), "expected": [
            exp("R2", ["C-A1", "C-A2"], id="F-R2-B-A", status="SUPPORTED", alert="NO",
                evidence_ids=["EV-C-A1", "EV-C-A2"],
                reason_contains=["6,051 → 6,177 HK$ million", "+126 (+2.1%)", "Không cộng số của lô khác."]),
            exp("R2", ["C-B1", "C-B2"], id="F-R2-B-B", status="UNVERIFIED", alert="NEEDS_REVIEW",
                evidence_ids=["EV-C-B1", "EV-C-B2"],
                reason_contains=["300 → 250 HK$ million", "giảm -50 (-16.7%)", "Không cộng số của lô khác."]),
        ]}],
        multi_bond_r2_extra,
    )

    def multi_bond_g1_extra(first: dict[str, Any]) -> list[tuple[bool, str]]:
        findings = first["two-bonds-g1"]["findings"]
        group_a, group_b = {"C-A1", "C-A2"}, {"C-B1", "C-B2"}
        checks: list[tuple[bool, str]] = []
        ids = [f.get("id") for f in findings]
        checks.append((len(ids) == len(set(ids)), f"finding ids must be unique, got {ids}"))
        for finding in findings:
            cids = set(finding.get("claimIds") or [])
            if not (cids <= group_a or cids <= group_b):
                checks.append((False, f"finding {finding.get('id')} mixes claims across bonds: {sorted(cids)}"))
        rule_counts: dict[str, int] = {}
        for finding in findings:
            rule_counts[rule_of(finding)] = rule_counts.get(rule_of(finding), 0) + 1
        checks.append((rule_counts == {"G1": 2},
                       f"expected exactly two G1 findings, got {rule_counts}"))
        return checks or [(True, "")]

    suite.valid_case(
        "per_bond_g1_chains_own_claims", "multi_bond_isolation",
        "Both bonds have their own unit-change chain; expect two G1 findings with per-bond claim ids and the "
        "global G-rule suffix counter (F-G1-B-A-1, F-G1-B-B-2).",
        [{"label": "two-bonds-g1", "request": make_request(ws_multi_bond_g1(), "run-eval-mb-g1"), "expected": [
            exp("G1", ["C-A1", "C-A2"], id="F-G1-B-A-1", status="UNVERIFIED", alert="NEEDS_REVIEW",
                evidence_ids=["EV-C-A1", "EV-C-A2"]),
            exp("G1", ["C-B1", "C-B2"], id="F-G1-B-B-2", status="UNVERIFIED", alert="NEEDS_REVIEW",
                evidence_ids=["EV-C-B1", "EV-C-B2"]),
        ]}],
        multi_bond_g1_extra,
    )

    # ---- unknown_pub_date_replay -----------------------------------------
    def g5_extra(first: dict[str, Any]) -> list[tuple[bool, str]]:
        findings = first["undated-with-dated"]["findings"]
        g5 = [f for f in findings if rule_of(f) == "G5"]
        ok = (
            len(findings) == 1 and len(g5) == 1
            and "C-D1" not in g5[0].get("claimIds", [])
            and g5[0].get("alertDecision") == "NEEDS_REVIEW"
            and g5[0].get("status") == "UNVERIFIED"
        )
        return [(ok, f"G5 must cite only the two undated claims with alert NEEDS_REVIEW; got "
                      f"{[(f.get('id'), f.get('claimIds'), f.get('alertDecision')) for f in findings]}")]

    suite.valid_case(
        "undated_claims_only_in_g5_finding", "unknown_pub_date_replay",
        "Undated document carries C-U1/C-U2 while dated document carries C-D1; G5 must list only the undated "
        "claims, UNVERIFIED / NEEDS_REVIEW.",
        [{"label": "undated-with-dated", "request": make_request(ws_g5(True), "run-eval-g5"),
          "expected": [
              exp("G5", ["C-U1", "C-U2"], id="F-G5-B-EVAL-1-1", status="UNVERIFIED", alert="NEEDS_REVIEW",
                  evidence_ids=["EV-C-U1", "EV-C-U2"],
                  reason_contains=["các claim C-U1, C-U2 (bond B-EVAL-1)"]),
          ]}],
        g5_extra,
    )

    def hist_extra(first: dict[str, Any]) -> list[tuple[bool, str]]:
        findings = first["historical-replay"]["findings"]
        g5 = next((f for f in findings if rule_of(f) == "G5"), None)
        r2 = next((f for f in findings if rule_of(f) == "R2"), None)
        checks = [
            (g5 is not None and g5.get("claimIds") == ["C-HIST-U"],
             f"G5 must cite only the undated claim C-HIST-U, got {None if g5 is None else g5.get('claimIds')}"),
            (g5 is not None and g5.get("alertDecision") == "NEEDS_REVIEW" and g5.get("status") == "UNVERIFIED",
             "G5 must be UNVERIFIED / NEEDS_REVIEW"),
            (r2 is not None and "C-HIST-U" not in (r2.get("claimIds") or []),
             "R2 must not include the undated claim"),
            (g5 is not None and r2 is not None and not (set(g5["claimIds"]) & set(r2["claimIds"])),
             "no finding may mix dated domain claims with the undated claim"),
        ]
        return checks

    hist_request = make_request(
        ws_historical_replay(), "run-historical-eval-1", mode="HISTORICAL_REPLAY", as_of_date=AS_OF_DATE
    )
    suite.valid_case(
        "historical_replay_dated_r2_and_undated_g5_separate", "unknown_pub_date_replay",
        "HISTORICAL_REPLAY request containing a dated R2 chain and an undated-document claim: R2 cites only dated "
        "claims, G5 reports only the undated claim with alert NEEDS_REVIEW, and no finding mixes them.",
        [{"label": "historical-replay", "request": hist_request, "expected": [
            exp("R2", ["C-R2-1", "C-R2-2"], id="F-R2-B-HIST-1", status="SUPPORTED", alert="NO",
                evidence_ids=["EV-C-R2-1", "EV-C-R2-2"],
                reason_contains=["6,051 → 6,177 HK$ million", "Không cộng số của lô khác."]),
            exp("G5", ["C-HIST-U"], id="F-G5-B-HIST-1-1", status="UNVERIFIED", alert="NEEDS_REVIEW",
                evidence_ids=["EV-C-HIST-U"],
                reason_contains=["các claim C-HIST-U (bond B-HIST-1)"]),
        ]}],
        hist_extra,
    )

    # ---- metric_normalization --------------------------------------------
    suite.valid_case(
        "fuzzy_metric_spellings_join_one_chain_g1", "metric_normalization",
        "The same metric spelled 'Proceeds Allocated' and 'allocated_proceeds' must join one "
        "temporal chain and fire G1 (unit change), not be treated as unrelated metrics.",
        [{"label": "live", "request": make_request(ws_fuzzy_metric_join(), "run-eval-fuzzy-g1"),
          "expected": [
              exp("G1", ["C-FZ-1", "C-FZ-2"], status="UNVERIFIED", alert="NEEDS_REVIEW",
                  reason_contains=['đổi từ "HK$ million" sang "HK$ thousand"']),
          ]}],
    )
    suite.valid_case(
        "word_order_variant_g6_still_fires", "metric_normalization",
        "Word-order variants of one metric ('Proceeds allocated' vs 'allocated_proceeds') "
        "reporting two values for one period across reports still yield one G6 review.",
        [{"label": "live", "request": make_request(ws_fuzzy_word_order_g6(), "run-eval-fuzzy-g6"),
          "expected": [
              exp("G6", ["C-FZ-1", "C-FZ-2"], status="UNVERIFIED", alert="NEEDS_REVIEW",
                  reason_contains=["cùng kỳ FY2024", "100 HK$ million", "150 HK$ million"]),
          ]}],
    )
    suite.valid_case(
        "distinct_metrics_never_merge", "metric_normalization",
        "'Proceeds allocated' and 'Total proceeds allocated' are different token sets and must "
        "stay separate metrics: two same-period values (100 vs 150) produce no finding.",
        [{"label": "live", "request": make_request(ws_distinct_metrics(), "run-eval-distinct"),
          "expected": []}],
    )

    # ---- server_quote_verification (G7) -----------------------------------
    def quote_mismatch_extra(first: dict[str, Any]) -> list[tuple[bool, str]]:
        entry = first["live"]
        engine = entry["result"]["engine"]
        return [
            (engine.get("quotesMismatched") == 1, f"engine.quotesMismatched {engine.get('quotesMismatched')}"),
            (engine.get("quotesChecked") == 1, f"engine.quotesChecked {engine.get('quotesChecked')}"),
            (bool(entry["findings"]) and rule_of(entry["findings"][0]) == "G7",
             "the only finding must be G7"),
        ]

    suite.valid_case(
        "quote_not_on_page_fires_g7", "server_quote_verification",
        "An evidence quote that does not occur on the cited page text (payload bypassing client "
        "validation) is caught server-side: G7 UNVERIFIED / NEEDS_REVIEW and engine quote counts.",
        [{"label": "live", "request": make_request(ws_quote_mismatch(), "run-eval-quote-mismatch"),
          "expected": [
              exp("G7", ["C-QV-1"], status="UNVERIFIED", alert="NEEDS_REVIEW",
                  reason_contains=["C-QV-1", "không tìm thấy trong văn bản của trang đã trích"]),
          ]}],
        quote_mismatch_extra,
    )
    suite.valid_case(
        "clean_quotes_no_g7", "server_quote_verification",
        "On a workspace whose quotes all match their pages, no G7 fires and "
        "engine.quotesMismatched stays 0 while quotesChecked counts every evidence record.",
        [{"label": "live", "request": make_request(ws_g1(), "run-eval-quotes-clean"),
          "expected": [
              exp("G1", ["C-G1-1", "C-G1-2"], id="F-G1-B-EVAL-1-1", status="UNVERIFIED",
                  alert="NEEDS_REVIEW", evidence_ids=["EV-C-G1-1", "EV-C-G1-2"]),
          ]}],
        lambda first: [
            (first["live"]["result"]["engine"].get("quotesMismatched") == 0, "clean workspace must not mismatch quotes"),
            (first["live"]["result"]["engine"].get("quotesChecked") == 2, "expected 2 checked quotes"),
            (not any(rule_of(f) == "G7" for f in first["live"]["findings"]), "G7 must not fire on clean quotes"),
        ],
    )

    # ---- commitment_gap (G8) ----------------------------------------------
    suite.valid_case(
        "commitment_gap_fires_g8_not_g6", "commitment_gap",
        "A COMMITMENT claim (100) and a REPORTED_ACTUAL claim (80) for the same metric/period "
        "fire the G8 commitment-gap (UNVERIFIED / NEEDS_REVIEW); the mixed-basis group must not "
        "fire G6, and the informational G3 basis-change is expected.",
        [{"label": "live", "request": make_request(ws_commitment_gap("80"), "run-eval-gap-80"),
          "expected": [
              exp("G3", ["C-COMMIT", "C-ACTUAL"], status="SUPPORTED", alert="NO"),
              exp("G8", ["C-COMMIT", "C-ACTUAL"], status="UNVERIFIED", alert="NEEDS_REVIEW",
                  reason_contains=["Cam kết", "là 100", "chỉ là 80"]),
          ]}],
    )
    suite.valid_case(
        "commitment_met_no_g8", "commitment_gap",
        "When the reported actual (110) meets the commitment (100), G8 must stay silent; only "
        "the informational G3 basis-change fires.",
        [{"label": "live", "request": make_request(ws_commitment_gap("110"), "run-eval-gap-met"),
          "expected": [
              exp("G3", ["C-COMMIT", "C-ACTUAL"], status="SUPPORTED", alert="NO"),
          ]}],
        lambda first: [
            (not any(rule_of(f) == "G8" for f in first["live"]["findings"]), "G8 must not fire when the commitment is met"),
        ],
    )

    # ---- real_data_mtr -----------------------------------------------------
    suite.valid_case(
        "mtr_real_page10_claims_g5_only", "real_data_mtr",
        "Hand-labelled real-document case: C1-C4 use the verified MTR Sustainable Finance Report "
        "2024 page-10 quotes (GHG 903,722,000 -> 881,474,236 kgCO2e; passenger-km 18,770,795,518 "
        "-> 19,601,961,573). With the report undated and the listing notice dated 2024-09-20, the "
        "expected engine output is exactly one G5 finding citing the four report claims.",
        [{"label": "live", "request": make_request(ws_real_mtr_claims(), "run-eval-mtr-c1c4"),
          "expected": [
              exp("G5", ["C-MTR-C1", "C-MTR-C2", "C-MTR-C3", "C-MTR-C4"],
                  status="UNVERIFIED", alert="NEEDS_REVIEW",
                  reason_contains=["các claim C-MTR-C1, C-MTR-C3, C-MTR-C2, C-MTR-C4 (bond B-MTR-2034)"]),
          ]}],
        lambda first: [
            ({rule_of(f) for f in first["live"]["findings"]} == {"G5", "G9"},
             f"real MTR C1-C4 must fire G5 plus G9 informational change, got "
             f"{sorted({rule_of(f) for f in first['live']['findings']})}"),
            (any(f.get("rule") == "G9" and "-2.46%" in str(f.get("reason")) and f.get("alertDecision") == "NO"
                 for f in first["live"]["findings"]),
             "G9 must report the MTR emissions change of -2.46% as an informational NO alert"),
            (not any(f.get("alertDecision") == "NEEDS_REVIEW" and rule_of(f) == "G9"
                     for f in first["live"]["findings"]),
             "G9 must never raise a NEEDS_REVIEW alert"),
            (first["live"]["result"]["engine"].get("quotesMismatched") == 0,
             "verified real quotes must not mismatch their page text"),
            (first["live"]["result"]["engine"].get("quotesChecked") == 4,
             "all four evidence records carry page text and must be checked"),
        ],
    )
    suite.valid_case(
        "mtr_real_rounding_pair_g1_g5_no_false_g6", "real_data_mtr",
        "Hand-labelled real-document case: MTR narrative rounding (HKD29.1 billion, p.2) against "
        "the table total (HKD 29,075,744,705, p.3) for the same 2024 period fires G1 (unit change), "
        "and G5 (undated report). Unit conversion and displayed precision suppress the false G6 contradiction.",
        [{"label": "live", "request": make_request(ws_real_mtr_rounding(), "run-eval-mtr-a1a2"),
          "expected": [
              exp("G1", ["C-MTR-A1", "C-MTR-A2"], status="UNVERIFIED", alert="NEEDS_REVIEW",
                  reason_contains=['đổi từ "HKD billion" sang "HKD"']),
              exp("G5", ["C-MTR-A1", "C-MTR-A2"], status="UNVERIFIED", alert="NEEDS_REVIEW"),
          ]}],
    )

    # ---- schema_violations -----------------------------------------------
    base_missing_ev = ws_r2()
    base_missing_ev["claims"][0]["evidenceIds"] = ["EV-DOES-NOT-EXIST"]
    suite.invalid_case(
        "missing_evidence_reference", "schema_violations",
        "Claim cites an evidence id that does not exist in the workspace.",
        json_body=make_request(base_missing_ev, "run-eval-bad-evidence"),
        request_id="run-eval-bad-evidence", violation="unknown evidence reference on claim",
    )
    bad_contract = make_request(ws_r2(), "run-eval-bad-contract")
    bad_contract["contractVersion"] = "sentinel-analysis-v0"
    suite.invalid_case(
        "unsupported_contract_version", "schema_violations",
        "contractVersion is not sentinel-analysis-v1.",
        json_body=bad_contract, request_id="run-eval-bad-contract",
        violation="unsupported contractVersion",
    )
    suite.invalid_case(
        "invalid_json_body", "schema_violations",
        "Request body is truncated, syntactically invalid JSON.",
        has_json_body=False,
        content=b'{"contractVersion": "sentinel-analysis-v1", "requestId": ',
        headers={"content-type": "application/json"},
        expected_statuses=(400, 422), violation="invalid JSON syntax",
    )
    suite.invalid_case(
        "non_dict_json_body", "schema_violations",
        "Request body is a JSON array instead of an AnalysisRequest object.",
        json_body=[{"contractVersion": CONTRACT_VERSION, "requestId": "run-eval-array"}],
        expected_statuses=(400, 422), violation="non-object JSON body",
    )
    bad_bond = ws_r2()
    bad_bond["claims"][0]["bondId"] = "B-DOES-NOT-EXIST"
    suite.invalid_case(
        "unknown_bond_reference", "schema_violations",
        "Claim references a bond id that is not defined in the workspace.",
        json_body=make_request(bad_bond, "run-eval-bad-bond"),
        request_id="run-eval-bad-bond", violation="unknown bondId on claim",
    )
    bad_doc = ws_r2()
    bad_doc["claims"][0]["documentId"] = "D-DOES-NOT-EXIST"
    suite.invalid_case(
        "unknown_document_reference", "schema_violations",
        "Claim references a document id that is not defined in the workspace.",
        json_body=make_request(bad_doc, "run-eval-bad-doc"),
        request_id="run-eval-bad-doc", violation="unknown documentId on claim",
    )
    dup = ws_r2()
    dup["claims"].append(copy.deepcopy(dup["claims"][1]))
    suite.invalid_case(
        "duplicate_claim_id", "schema_violations",
        "Two claims share the same id (duplicate graph node id).",
        json_body=make_request(dup, "run-eval-dup-claim"),
        request_id="run-eval-dup-claim", violation="duplicate node id",
    )
    bad_scope = ws_r2()
    bad_scope["claims"][0]["scope"] = "SPACESHIP"
    suite.invalid_case(
        "invalid_scope_enum", "schema_violations",
        "Claim scope uses an out-of-enum value (SPACESHIP); the service now enforces the "
        "client-side scope enum server-side.",
        json_body=make_request(bad_scope, "run-eval-bad-scope"),
        request_id="run-eval-bad-scope", violation="scope outside allowed enum",
    )
    bad_event = ws_r2()
    bad_event["claims"][0]["eventType"] = "TEA_BREAK"
    suite.invalid_case(
        "invalid_event_type_enum", "schema_violations",
        "Claim eventType uses an out-of-enum value (TEA_BREAK); rejected server-side.",
        json_body=make_request(bad_event, "run-eval-bad-event"),
        request_id="run-eval-bad-event", violation="eventType outside allowed enum",
    )

    # ---- contract_echo ----------------------------------------------------
    def contract_rich_extra(first: dict[str, Any]) -> list[tuple[bool, str]]:
        entry = first["rich-contract-live"]
        result = entry["result"]
        findings = entry["findings"]
        checks: list[tuple[bool, str]] = []
        checks.append((set(result.keys()) >= {"contractVersion", "requestId", "findings", "engine"},
                       f"result keys {sorted(result.keys())}"))
        checks.append((len(findings) == 5, f"expected 5 findings on rich workspace, got {len(findings)}"))
        checks.append((result["engine"].get("genericRules") == GENERIC_RULES,
                       f"live engine.genericRules {result['engine'].get('genericRules')}"))
        checks.append((result["engine"].get("genericApplied") is True, "live engine.genericApplied must be true"))
        workspace = entry["request"]["workspace"]
        for finding in findings:
            fid = finding.get("id", "")
            checks.append((str(fid).startswith("F-") and rule_of(finding) in set(DOMAIN_RULES + GENERIC_RULES),
                           f"finding id/rule prefix {fid!r}"))
            checks.append((trace_covered(finding, workspace), f"finding {fid} evidence trace does not resolve"))
            bonds = {c["bondId"] for c in workspace["claims"] if c["id"] in (finding.get("claimIds") or [])}
            checks.append((bonds == {"B-RICH-1"}, f"finding {fid} cites claims from bonds {sorted(bonds)}"))
        return checks

    suite.valid_case(
        "contract_echo_rich_live", "contract_echo",
        "Full contract echo and traceability check on the five-finding rich live workspace: requestId echoed, "
        "ids unique, enums valid, every claim/evidence id resolves and evidence belongs to a cited claim.",
        [{"label": "rich-contract-live", "request": make_request(ws_rich(), "run-live-eval-contract-rich"),
          "expected": rich_expected()}],
        contract_rich_extra,
    )

    def contract_replay_extra(first: dict[str, Any]) -> list[tuple[bool, str]]:
        entry = first["replay-contract"]
        result = entry["result"]
        findings = entry["findings"]
        checks = [
            (result.get("requestId") == "run-dev-replay-contract-mixed", "requestId must be echoed verbatim"),
            (result["engine"].get("genericApplied") is False, "replay engine.genericApplied must be false"),
            (result["engine"].get("genericRules") == [], "replay engine.genericRules must be []"),
            (len(findings) == 1 and [f.get("id") for f in findings] == ["F-R2-B-MIX-1"],
             f"replay must return only F-R2-B-MIX-1, got {[f.get('id') for f in findings]}"),
            (all(rule_of(f).startswith("R") for f in findings), "replay findings must be R-rule only"),
        ]
        return checks

    suite.valid_case(
        "contract_echo_replay_domain_finding", "contract_echo",
        "Replay request (run-dev-replay-...) on the mixed workspace echoes requestId, returns only F-R2-B-MIX-1, "
        "and reports engine.genericApplied=false with engine.genericRules=[].",
        [{"label": "replay-contract",
          "request": make_request(ws_mixed(), "run-dev-replay-contract-mixed"),
          "expected": mixed_replay_expected()}],
        contract_replay_extra,
    )

    # ---- gap_probes -------------------------------------------------------
    # G4 is unreachable for workspaces that pass the client's validateWorkspace
    # (claims require evidenceIds >= 1). The service's build_graph does not
    # enforce that rule, so an empty evidenceIds list is accepted and G4 fires.
    page = "Employee headcount: 10 people."
    g4 = WorkspaceBuilder().bond("B-EVAL-1")
    g4.document("D-2024", "2024-08-31", [page], period="2024").link("D-2024", "B-EVAL-1")
    g4.claim("C-G4-1", "D-2024", page, evidence_ids=[], eventDate="2024-06-30",
             reportingPeriod="FY2024", metricName="Employee headcount", valueRaw="10", unit="people")
    g4_ws = g4.build()

    def g4_extra(first: dict[str, Any]) -> list[tuple[bool, str]]:
        entry = first["g4-empty-evidence"]
        findings = entry["findings"]
        g4_findings = [f for f in findings if rule_of(f) == "G4"]
        ok = (
            len(findings) == 1 and len(g4_findings) == 1
            and g4_findings[0].get("evidenceIds") == []
            and g4_findings[0].get("status") == "UNVERIFIED"
            and g4_findings[0].get("alertDecision") == "NEEDS_REVIEW"
        )
        # Confirm the probe workspace really is client-schema-invalid (evidenceIds min 1).
        invalid_for_client = any(not c.get("evidenceIds") for c in g4_ws["claims"])
        return [
            (ok, f"G4 probe expected one G4 finding with empty evidenceIds; got "
                 f"{[(f.get('id'), f.get('evidenceIds')) for f in findings]}"),
            (invalid_for_client, "G4 probe workspace must violate the client evidenceIds >= 1 rule"),
        ]

    suite.valid_case(
        "g4_reachable_via_empty_evidence_ids", "gap_probes",
        "Server-side gap probe: a claim with evidenceIds: [] violates the client schema (min 1) but is accepted "
        "by the service (HTTP 200) and triggers G4 UNVERIFIED / NEEDS_REVIEW with empty evidenceIds. G4 is "
        "therefore unreachable on schema-valid workspaces.",
        [{"label": "g4-empty-evidence",
          "request": make_request(g4_ws, "run-eval-g4-probe"),
          "expected": [
              exp("G4", ["C-G4-1"], id="F-G4-B-EVAL-1-1", status="UNVERIFIED", alert="NEEDS_REVIEW",
                  evidence_ids=[], reason_contains=["chưa có bản ghi bằng chứng: C-G4-1"]),
          ]}],
        g4_extra,
    )


def run_gap_probes(suite: EvaluationSuite) -> None:
    """Informational probes for server validation vs the client schema (not counted as cases)."""
    broken = ws_r2()
    del broken["claims"][0]["evidenceIds"]
    suite.probe(
        "missing_evidenceIds_field",
        "Claim omits the required evidenceIds key (client schema requires it); the service "
        "catches the KeyError path and answers 422 instead of 500.",
        make_request(broken, "run-probe-missing-evidenceIds"),
    )

    mismatch = ws_r2()
    mismatch["evidence"][0]["quote"] = "This sentence does not occur on any cited page."
    suite.probe(
        "evidence_quote_not_on_page",
        "Evidence quote does not occur on the cited document page; since engine 1.2.0 the "
        "service re-checks quotes itself and reports the mismatch as a G7 finding.",
        make_request(mismatch, "run-probe-quote-mismatch"),
    )


# ---------------------------------------------------------------------------
# Metrics
# ---------------------------------------------------------------------------


def compute_headline(suite: EvaluationSuite) -> dict[str, Any]:
    tp = fp = fn = false_yes = 0
    total_findings = covered = zero_evidence = 0
    for run in suite.analysis_runs:
        findings = run.get("findings") or []
        matches = run.get("matches") or []
        fp += len(run.get("fp") or [])
        fn += len(run.get("fn") or [])
        tp += len(matches)
        matched = {ai: ei for ai, ei in matches}
        for index, finding in enumerate(findings):
            if finding.get("alertDecision") == "YES":
                if index not in matched or run["expected"][matched[index]].get("alert") != "YES":
                    false_yes += 1
            total_findings += 1
            if not finding.get("evidenceIds"):
                zero_evidence += 1
            if trace_covered(finding, run["request"]["workspace"]):
                covered += 1

    precision = tp / (tp + fp) if (tp + fp) else None
    recall = tp / (tp + fn) if (tp + fn) else None
    if precision is not None and recall is not None and (precision + recall) > 0:
        f1 = 2 * precision * recall / (precision + recall)
    else:
        f1 = None

    def rnd(value: float | None) -> float | None:
        return None if value is None else round(value, 4)

    passed = sum(1 for case in suite.cases if case["pass"])
    total = len(suite.cases)
    rejected = sum(1 for payload in suite.invalid_payloads if payload["rejected"])
    invalid_total = len(suite.invalid_payloads)
    det_checks = suite.determinism_checks
    deterministic = bool(det_checks) and all(check["identical"] for check in det_checks)
    completed_runs = sum(1 for run in suite.analysis_runs if run.get("findings") is not None)

    return {
        "casesPassed": passed,
        "casesTotal": total,
        "casesPassRate": rnd(passed / total if total else None),
        "precision": rnd(precision),
        "recall": rnd(recall),
        "f1": rnd(f1),
        "findingLevel": {
            "truePositives": tp,
            "falsePositives": fp,
            "falseNegatives": fn,
            "predictedFindings": tp + fp,
            "expectedFindings": tp + fn,
            "analysisRunsWithResults": completed_runs,
        },
        "falseYesAlerts": false_yes,
        "falseYesTarget": 0,
        "evidenceTraceCoverage": rnd(covered / total_findings if total_findings else None),
        "evidenceTraceCoveredFindings": covered,
        "evidenceTraceTotalFindings": total_findings,
        "findingsWithZeroEvidenceIds": zero_evidence,
        "schemaViolationsCaught": {
            "rejected": rejected,
            "total": invalid_total,
            "rate": rnd(rejected / invalid_total if invalid_total else None),
        },
        "determinism": {
            "repeatedRunsIdentical": deterministic,
            "checks": [
                {
                    "case": check["case"],
                    "label": check["label"],
                    "repeatCount": check["repeatCount"],
                    "identical": check["identical"],
                    "responseSha256": check["sha256"],
                }
                for check in det_checks
            ],
        },
    }


def family_summary(cases: list[dict[str, Any]]) -> dict[str, Any]:
    families: dict[str, Any] = {}
    for case in cases:
        entry = families.setdefault(
            case["family"], {"total": 0, "passed": 0, "failed": 0, "cases": []}
        )
        entry["total"] += 1
        entry["passed"] += 1 if case["pass"] else 0
        entry["failed"] += 0 if case["pass"] else 1
        entry["cases"].append(case["name"])
    return families


def build_anomalies(suite: EvaluationSuite) -> list[str]:
    anomalies: list[str] = []
    probes = {probe["name"]: probe for probe in suite.probes}

    g4_case = next((c for c in suite.cases if c["name"] == "g4_reachable_via_empty_evidence_ids"), None)
    if g4_case is not None and g4_case["pass"]:
        findings = (g4_case["actual"] or [{}])[0].get("findings") or []
        detail = [
            {"id": f.get("id"), "status": f.get("status"), "alertDecision": f.get("alertDecision"),
             "evidenceIds": f.get("evidenceIds")}
            for f in findings
        ]
        anomalies.append(
            "G4 (missing-evidence) is defensive/unreachable on schema-valid workspaces: the client "
            "validateWorkspace requires every claim to carry at least one evidenceId, so a client-valid "
            "payload cannot reach G4. The service's build_graph does not enforce that min(1) rule: case "
            "'g4_reachable_via_empty_evidence_ids' posted a claim with evidenceIds: [] and received HTTP 200 "
            f"with findings {json.dumps(detail, ensure_ascii=False)}. G4 is therefore reachable only through "
            "payloads that the client schema rejects."
        )

    probe = probes.get("missing_evidenceIds_field")
    if probe is not None:
        anomalies.append(
            "Server validation note: a claim missing the required evidenceIds key returns HTTP "
            f"{probe['httpStatus']} (the KeyError path in build_graph is caught and mapped to a "
            "422 invalid-request response, never a 500)."
        )
    probe = probes.get("evidence_quote_not_on_page")
    if probe is not None:
        findings = probe.get("findings") or []
        rules = sorted({f.get("rule") for f in findings})
        anomalies.append(
            "Quote verification is enforced server-side since engine 1.2.0 (rule G7): the "
            f"quote-not-on-page probe returned HTTP {probe['httpStatus']} with findings {rules}. "
            "It still fires only for payloads that bypass the client's validateWorkspace, which "
            "rejects such workspaces before the request is sent."
        )
    anomalies.append(
        "asOfDate is carried in the request but the engine does not filter documents by it; exclusion of "
        "undated documents from historical replay is a client-side step (createAnalysisRequest). The service "
        "flags undated-document claims with G5 (alert NEEDS_REVIEW) when they are present in the submitted workspace."
    )
    return anomalies


# ---------------------------------------------------------------------------
# Reports
# ---------------------------------------------------------------------------


def rules_label(items: list[dict[str, Any]]) -> str:
    counts: dict[str, int] = {}
    order: list[str] = []
    for item in items:
        rule = item.get("rule") or "?"
        if rule not in counts:
            counts[rule] = 0
            order.append(rule)
        counts[rule] += 1
    if not order:
        return "none"
    return ", ".join(f"{rule}×{counts[rule]}" for rule in order)


def case_expectation_text(case: dict[str, Any]) -> str:
    if case["kind"] == "invalid_payload":
        statuses = "/".join(str(s) for s in case["expected"]["httpStatus"])
        return f"HTTP {statuses} rejected"
    parts = [
        f"{run['label']}: {rules_label(run['expectedFindings'])}"
        + (f" ({run['postCount']}x identical)" if run.get("postCount", 1) > 1 else "")
        for run in case["expected"]
    ]
    return "; ".join(parts)


def case_actual_text(case: dict[str, Any]) -> str:
    if case["kind"] == "invalid_payload":
        return f"HTTP {case['actual']['httpStatus']}"
    parts = []
    for run in case["actual"]:
        label = f"{run['label']}: "
        if run.get("httpStatus") != 200:
            parts.append(f"{label}HTTP {run['httpStatus']}")
            continue
        extra = ""
        if "repeatedResponsesByteIdentical" in run:
            extra = ", identical" if run["repeatedResponsesByteIdentical"] else ", DIFFERENT"
        parts.append(f"{label}{rules_label(run.get('findings') or [])}{extra}")
    return "; ".join(parts)


def _md(value: Any) -> str:
    return str(value).replace("|", "\\|").replace("\n", " ")


def _ratio(value: float | None) -> str:
    return "n/a" if value is None else f"{value:.4f}"


def _pct(value: float | None) -> str:
    return "n/a" if value is None else f"{value * 100:.1f}%"


def render_markdown(report: dict[str, Any]) -> str:
    headline = report["headline"]
    finding_level = headline["findingLevel"]
    schema = headline["schemaViolationsCaught"]
    determinism = headline["determinism"]
    det_mismatches = sum(1 for check in determinism["checks"] if not check["identical"])
    det_text = (
        ("yes" if determinism["repeatedRunsIdentical"] else "NO")
        + f" ({len(determinism['checks'])} repeated-request checks, {det_mismatches} mismatches)"
    )

    lines: list[str] = []
    lines.append("# VeriGreen graph runtime — hand-built evaluation report")
    lines.append("")
    lines.append(f"> **Disclaimer:** {report['disclaimer']}")
    lines.append("")
    lines.append(
        f"Generated: {report['generatedAt']} · Transport: in-process FastAPI TestClient "
        f"(`GET /health`, `POST /analyze`) · Engine: {report['service'].get('engine', 'n/a')} "
        f"{report['service'].get('version', '')} · Contract: {report['service'].get('contract', 'n/a')}"
    )
    lines.append("")
    lines.append("## Headline")
    lines.append("")
    lines.append("| Metric | Result | Target |")
    lines.append("| --- | --- | --- |")
    lines.append(
        f"| Cases passed / total | {headline['casesPassed']} / {headline['casesTotal']} "
        f"({_pct(headline['casesPassRate'])}) | 100% |"
    )
    lines.append(
        f"| Precision (finding level) | {_ratio(headline['precision'])} "
        f"({finding_level['truePositives']} / {finding_level['predictedFindings']}) | — |"
    )
    lines.append(
        f"| Recall (finding level) | {_ratio(headline['recall'])} "
        f"({finding_level['truePositives']} / {finding_level['expectedFindings']}) | — |"
    )
    lines.append(f"| F1 (finding level) | {_ratio(headline['f1'])} | — |")
    lines.append(f"| False YES alerts | {headline['falseYesAlerts']} | {headline['falseYesTarget']} |")
    lines.append(
        f"| Evidence trace coverage | {_pct(headline['evidenceTraceCoverage'])} "
        f"({headline['evidenceTraceCoveredFindings']} / {headline['evidenceTraceTotalFindings']} findings) "
        "| 100% |"
    )
    lines.append(
        f"| Schema violations caught | {schema['rejected']} / {schema['total']} "
        f"({_pct(schema['rate'])}) | 100% |"
    )
    lines.append(f"| Determinism: repeated runs identical | {det_text} | yes |")
    lines.append("")
    lines.append(
        f"Finding-level confusion matrix: TP={finding_level['truePositives']}, "
        f"FP={finding_level['falsePositives']}, FN={finding_level['falseNegatives']} across "
        f"{finding_level['analysisRunsWithResults']} analysis runs. "
        f"Findings with an empty evidenceIds list: {headline['findingsWithZeroEvidenceIds']} "
        "(one G4 gap probe; see Anomalies)."
    )
    lines.append("")
    lines.append("## Definitions")
    lines.append("")
    for key, text in report["metricDefinitions"].items():
        lines.append(f"- **{key}:** {text}")
    lines.append("")
    lines.append("## Results by family")
    lines.append("")
    lines.append("| Family | Passed | Failed | Total |")
    lines.append("| --- | --- | --- | --- |")
    for family, entry in report["perFamily"].items():
        lines.append(f"| {_md(family)} | {entry['passed']} | {entry['failed']} | {entry['total']} |")
    lines.append("")
    lines.append("## Cases")
    lines.append("")
    lines.append("| # | Case | Family | Expected | Actual | Pass |")
    lines.append("| --- | --- | --- | --- | --- | --- |")
    for index, case in enumerate(report["cases"], start=1):
        lines.append(
            f"| {index} | `{_md(case['name'])}` | {_md(case['family'])} | {_md(case_expectation_text(case))} "
            f"| {_md(case_actual_text(case))} | {'PASS' if case['pass'] else 'FAIL'} |"
        )
    lines.append("")
    failing = [case for case in report["cases"] if not case["pass"]]
    lines.append("## Failures")
    lines.append("")
    if not failing:
        lines.append("No failing cases.")
    else:
        for case in failing:
            lines.append(f"### `{case['name']}` ({case['family']})")
            lines.append("")
            lines.append(case["description"])
            lines.append("")
            for failure in case["failures"]:
                lines.append(f"- {failure}")
            lines.append("")
    lines.append("")
    lines.append("## Informational validation probes (not counted as cases)")
    lines.append("")
    lines.append("| Probe | HTTP | Findings | Observation |")
    lines.append("| --- | --- | --- | --- |")
    for probe in report["probes"]:
        lines.append(
            f"| `{_md(probe['name'])}` | {probe['httpStatus']} | {_md(rules_label(probe['findings']))} "
            f"| {_md(probe['description'])} |"
        )
    lines.append("")
    lines.append("## Anomalies and notes")
    lines.append("")
    for anomaly in report["anomalies"]:
        lines.append(f"- {anomaly}")
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

    suite = EvaluationSuite()
    health_response = CLIENT.get("/health")
    try:
        health_body = health_response.json()
    except Exception:
        health_body = {"status": "invalid-json"}
    health_ok = (
        health_response.status_code == 200
        and isinstance(health_body, dict)
        and health_body.get("status") == "ok"
    )

    build_cases(suite)
    run_gap_probes(suite)

    headline = compute_headline(suite)
    families = family_summary(suite.cases)
    anomalies = build_anomalies(suite)

    report: dict[str, Any] = {
        "suite": "verigreen-synthetic-evaluation",
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "disclaimer": DISCLAIMER,
        "service": {
            "healthHttpStatus": health_response.status_code,
            "health": health_body,
            "engine": health_body.get("engine") if isinstance(health_body, dict) else None,
            "version": health_body.get("version") if isinstance(health_body, dict) else None,
            "contract": health_body.get("contract") if isinstance(health_body, dict) else None,
            "transport": "in-process FastAPI TestClient (GET /health, POST /analyze)",
        },
        "metricDefinitions": {
            "findingMatching": (
                "Each predicted finding from every analysis run is matched one-to-one to an expected finding "
                "by rule id prefix (R1-R4, G1-G9) and exact claim-id set (plus exact finding id where the "
                "contract fixes it); unmatched predictions are false positives and unmatched expectations are "
                "false negatives."
            ),
            "precisionRecallF1": (
                "Precision = TP/(TP+FP), Recall = TP/(TP+FN), F1 = 2PR/(P+R), measured at finding level over "
                "all analysis runs. Synthetic suite figures only."
            ),
            "falseYesAlerts": (
                "Predicted findings with alertDecision YES that do not match an expected finding whose expected "
                "alertDecision is YES (target 0)."
            ),
            "evidenceTraceCoverage": (
                "Share of predicted findings whose claimIds all exist in the request workspace, whose "
                "evidenceIds all exist in the workspace, and where every evidenceId is listed on at least one "
                "cited claim (target 100%)."
            ),
            "schemaViolationsCaught": (
                "Invalid payloads rejected with a 4xx HTTP status divided by all invalid payloads sent "
                "(target 100%)."
            ),
            "determinism": (
                "Repeated identical HTTP requests (same JSON body: 3x on the rich live workspace, 2x on the "
                "mixed replay workspace) returning byte-identical response bodies (target: identical)."
            ),
            "expectedFindings": (
                "Expectations are derived from the pipeline rule logic (R1-R4 in run_rules.py, G1-G9 in "
                "generic_rules.py) and the sentinel-analysis-v1 contract; the report is regenerated from the "
                "actual run results each time this script executes."
            ),
        },
        "headline": headline,
        "perFamily": families,
        "cases": suite.cases,
        "probes": suite.probes,
        "anomalies": anomalies,
        "healthOk": health_ok,
    }

    json_path = EVAL_DIR / "evaluation_report.json"
    md_path = EVAL_DIR / "evaluation_report.md"
    json_path.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
    )
    md_path.write_text(render_markdown(report), encoding="utf-8", newline="\n")

    failed_cases = [case for case in suite.cases if not case["pass"]]
    print(f"Health: HTTP {health_response.status_code}, status={health_body.get('status') if isinstance(health_body, dict) else 'n/a'}")
    print(f"Cases passed: {headline['casesPassed']} / {headline['casesTotal']}")
    print(
        "Finding level: "
        f"TP={headline['findingLevel']['truePositives']} FP={headline['findingLevel']['falsePositives']} "
        f"FN={headline['findingLevel']['falseNegatives']} "
        f"precision={headline['precision']} recall={headline['recall']} f1={headline['f1']}"
    )
    print(f"False YES alerts: {headline['falseYesAlerts']}")
    print(
        f"Evidence trace coverage: {headline['evidenceTraceCoverage']} "
        f"({headline['evidenceTraceCoveredFindings']}/{headline['evidenceTraceTotalFindings']})"
    )
    print(
        f"Schema violations caught: {headline['schemaViolationsCaught']['rejected']} / "
        f"{headline['schemaViolationsCaught']['total']}"
    )
    print(f"Determinism (repeated runs identical): {headline['determinism']['repeatedRunsIdentical']}")
    for family, entry in families.items():
        print(f"  family {family}: {entry['passed']}/{entry['total']} passed")
    for case in failed_cases:
        print(f"FAIL [{case['family']}] {case['name']}")
        for failure in case["failures"][:12]:
            print("  - " + failure.encode("ascii", "backslashreplace").decode("ascii"))
    print(f"Wrote {json_path}")
    print(f"Wrote {md_path}")
    if failed_cases or not health_ok:
        print("EVALUATION SUITE FAILED")
        return 1
    print("EVALUATION SUITE PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
