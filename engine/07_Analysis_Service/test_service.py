#!/usr/bin/env python3
"""Deterministic checks for the VeriGreen graph runtime service.

Run:  python test_service.py
Uses only the standard library plus FastAPI's TestClient (httpx).

The synthetic workspace in step 3 is schema-valid against the web app's
validateWorkspace (checklist: relationship enum, createdAt, extractionMethod,
reviews array, one evidence per claim), so the same JSON can be re-validated
by the client-side validateAnalysisResult in scripts/eval or via Node.
"""

from __future__ import annotations

import hashlib
import json
import os
import sys
from pathlib import Path

from fastapi.testclient import TestClient

from analysis_api import app, GENERIC_RULES

ROOT = Path(__file__).resolve().parent.parent
BRIDGE = ROOT / "05_Product_Bridge"

CLIENT = TestClient(app)
CREATED_AT = "2026-12-30T00:00:00.000Z"


def load(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def expect(condition: bool, message: str) -> None:
    if not condition:
        print(f"FAIL: {message}")
        sys.exit(1)


def check_contract(result: dict, request: dict) -> None:
    expect(result.get("contractVersion") == "sentinel-analysis-v1", "contractVersion")
    expect(result.get("requestId") == request["requestId"], "requestId echo")
    expect(isinstance(result.get("findings"), list), "findings array")
    ids = [f["id"] for f in result["findings"]]
    expect(len(ids) == len(set(ids)), f"duplicate finding ids: {ids}")
    workspace_claims = {c["id"] for c in request["workspace"]["claims"]}
    workspace_evidence = {e["id"] for e in request["workspace"]["evidence"]}
    claim_evidence = {
        c["id"]: set(c["evidenceIds"]) for c in request["workspace"]["claims"]
    }
    statuses = {"SUPPORTED", "CONTRADICTED", "UNVERIFIED", "OUTDATED"}
    alerts = {"YES", "NO", "NEEDS_REVIEW"}
    for finding in result["findings"]:
        expect(finding["status"] in statuses, f"{finding['id']} status {finding['status']}")
        expect(finding["alertDecision"] in alerts, f"{finding['id']} alert {finding['alertDecision']}")
        expect(bool(finding["claimIds"]), f"{finding['id']} empty claimIds")
        for claim_id in finding["claimIds"]:
            expect(claim_id in workspace_claims, f"{finding['id']} unknown claim {claim_id}")
        for evidence_id in finding["evidenceIds"]:
            expect(evidence_id in workspace_evidence, f"{finding['id']} unknown evidence {evidence_id}")
            expect(
                any(evidence_id in claim_evidence[c] for c in finding["claimIds"]),
                f"{finding['id']} cites evidence unrelated to its claims: {evidence_id}",
            )


def user_workspace() -> dict:
    """Synthetic non-AAHK workspace that fires every reachable generic rule.

    G1 unit change, G2 scope change, G3 basis change, G5 undated source
    document, G6 same-period discrepancy. G4 (claim without evidence) is
    unreachable through a schema-valid workspace because claims require at
    least one evidence id; the graph builder rejects the payload instead
    (covered in step 3b). G7 (quote mismatch) and G8 (commitment gap) have
    their own dedicated workspaces in the later steps; the enum and
    metric-normalisation fixes are covered there too.
    """
    page1 = "Proceeds allocated: 100 HK$ million"
    page2 = "Proceeds allocated: 120,000 HK$ thousand (estimate)"
    page3 = "Avoided emissions 50,000 tCO2e/year"
    page4 = "Avoided emissions 60,000 tCO2e/year (bond-level estimate)"
    page5 = "Proceeds allocated: 150 HK$ million (restated table)"

    def claim(cid: str, doc: str, **overrides) -> dict:
        base = {
            "id": cid,
            "issuerId": "I-MTR",
            "bondId": "B-MTR-1",
            "documentId": doc,
            "evidenceIds": ["E-1"],
            "text": page1,
            "eventType": "PROCEEDS_ALLOCATION",
            "scope": "BOND",
            "scopeDescription": "whole bond",
            "basis": "REPORTED_ACTUAL",
            "eventDate": "2023-06-30",
            "reportingPeriod": "FY2023",
            "metricName": "Proceeds allocated",
            "valueRaw": "100",
            "unit": "HK$ million",
            "createdAt": CREATED_AT,
            "extractionMethod": "MANUAL",
        }
        base.update(overrides)
        return base

    def evidence(eid: str, doc: str, quote: str, page: int) -> dict:
        return {"id": eid, "documentId": doc, "page": page, "quote": quote}

    def link(lid: str, doc: str, quote: str) -> dict:
        return {
            "id": lid,
            "documentId": doc,
            "bondId": "B-MTR-1",
            "relationship": "REPORT_COVERS",
            "status": "CONFIRMED",
            "page": 1,
            "quote": quote,
        }

    return {
        "schemaVersion": "green-bond-v2",
        "issuers": [{"id": "I-MTR", "legalName": "MTR Corporation"}],
        "bonds": [
            {
                "id": "B-MTR-1",
                "issuerId": "I-MTR",
                "name": "MTR Green Bond 2022",
                "isin": "HK0000EXAMPLE",
                "identityStatus": "CONFIRMED",
                "identityNote": "Synthetic evaluation workspace.",
            }
        ],
        "documents": [
            {
                "id": "D-MTR-1",
                "issuerId": "I-MTR",
                "title": "MTR allocation report 2023",
                "type": "ALLOCATION_REPORT",
                "publisher": "MTR",
                "sourceUrl": "",
                "filename": "mtr-2023.pdf",
                "sha256": "a" * 64,
                "publicationDate": "2023-06-30",
                "publicationPrecision": "DAY",
                "reportingPeriod": "2023",
                "importedAt": CREATED_AT,
                "pages": [
                    {"number": 1, "text": page1},
                    {"number": 2, "text": page2},
                    {"number": 3, "text": page5},
                    {"number": 4, "text": page4},
                ],
                "origin": "UPLOAD",
            },
            {
                "id": "D-MTR-2",
                "issuerId": "I-MTR",
                "title": "MTR impact report 2024 (undated copy)",
                "type": "IMPACT_REPORT",
                "publisher": "MTR",
                "sourceUrl": "",
                "filename": "mtr-2024.pdf",
                "sha256": "b" * 64,
                "publicationDate": None,
                "publicationPrecision": "UNKNOWN",
                "reportingPeriod": "2024",
                "importedAt": CREATED_AT,
                "pages": [{"number": 1, "text": page3}],
                "origin": "UPLOAD",
            },
        ],
        "documentBondLinks": [
            link("L-MTR-1", "D-MTR-1", page1),
            link("L-MTR-2", "D-MTR-2", page3),
        ],
        "claims": [
            claim("C-MTR-1", "D-MTR-1", evidenceIds=["E-MTR-1"]),
            claim(
                "C-MTR-2",
                "D-MTR-1",
                evidenceIds=["E-MTR-2"],
                text=page2,
                eventDate="2024-06-30",
                reportingPeriod="FY2024",
                basis="ESTIMATE",
                valueRaw="120",
                unit="HK$ thousand",
            ),
            claim(
                "C-MTR-3",
                "D-MTR-2",
                evidenceIds=["E-MTR-3"],
                text=page3,
                eventType="REPORTING_EVIDENCE",
                scope="PROJECT",
                scopeDescription="solar project",
                basis="ESTIMATE",
                eventDate="2024-06-30",
                reportingPeriod="FY2024",
                metricName="Avoided emissions",
                valueRaw="50,000",
                unit="tCO2e/year",
            ),
            claim(
                "C-MTR-4",
                "D-MTR-1",
                evidenceIds=["E-MTR-4"],
                text=page5,
                valueRaw="150",
            ),
            claim(
                "C-MTR-5",
                "D-MTR-1",
                evidenceIds=["E-MTR-5"],
                text=page4,
                eventType="REPORTING_EVIDENCE",
                scope="BOND",
                scopeDescription="whole bond",
                basis="ESTIMATE",
                eventDate="2024-06-30",
                reportingPeriod="FY2024",
                metricName="Avoided emissions",
                valueRaw="60,000",
                unit="tCO2e/year",
            ),
        ],
        "evidence": [
            evidence("E-MTR-1", "D-MTR-1", page1, 1),
            evidence("E-MTR-2", "D-MTR-1", page2, 2),
            evidence("E-MTR-3", "D-MTR-2", page3, 1),
            evidence("E-MTR-4", "D-MTR-1", page5, 3),
            evidence("E-MTR-5", "D-MTR-1", page4, 4),
        ],
        "reviews": [],
    }


def main() -> int:
    health = CLIENT.get("/health").json()
    expect(health["status"] == "ok", "health")
    expect(health["version"] == "1.2.2", "engine version")
    expect(health["domainRules"] == [f"R{i}" for i in range(1, 5)], "domain rule list")
    expect(health["genericRules"] == GENERIC_RULES == [f"G{i}" for i in range(1, 10)], "generic rule list")
    source = Path(__file__).with_name("generic_rules.py").read_bytes()
    expect(health["genericRulesSha256"] == hashlib.sha256(source).hexdigest(), "health source hash")

    # 1. Pinned DEV replay: generic layer must stay OFF for replay request ids.
    dev = load(BRIDGE / "analysis_request_dev.json")
    response = CLIENT.post("/analyze", json=dev)
    expect(response.status_code == 200, f"dev analyze HTTP {response.status_code}")
    dev_result = response.json()
    check_contract(dev_result, dev)
    domain_ids = [f["id"] for f in dev_result["findings"]]
    expect(
        all(f["id"].split("-")[1].startswith("R") for f in dev_result["findings"]),
        f"replay must contain domain rules only, got {domain_ids}",
    )
    expect(dev_result["engine"]["genericApplied"] is False, "replay genericApplied off")
    print(f"DEV replay (replay id): {len(dev_result['findings'])} findings -> {domain_ids}")

    # 2. Same DEV workspace with a LIVE request id: generic layer runs.
    live = dict(dev)
    live["requestId"] = "run-live-test-1"
    response = CLIENT.post("/analyze", json=live)
    expect(response.status_code == 200, f"live analyze HTTP {response.status_code}")
    live_result = response.json()
    check_contract(live_result, live)
    expect(live_result["engine"]["genericApplied"] is True, "live genericApplied on")
    live_ids = [f["id"] for f in live_result["findings"]]
    print(f"DEV live request: {len(live_ids)} findings -> {live_ids}")

    # 3. A user-built (non-AAHK) workspace must exercise the generic rules.
    user_ws = user_workspace()
    user_request = {
        "contractVersion": "sentinel-analysis-v1",
        "requestId": "run-user-bond-1",
        "createdAt": CREATED_AT,
        "mode": "DOCUMENT_REVIEW",
        "asOfDate": "2026-12-30",
        "workspace": user_ws,
    }
    response = CLIENT.post("/analyze", json=user_request)
    expect(response.status_code == 200, f"user analyze HTTP {response.status_code}")
    user_result = response.json()
    check_contract(user_result, user_request)
    found_rules = sorted({f["id"].split("-")[1] for f in user_result["findings"]})
    print(f"USER bond: {len(user_result['findings'])} findings, rules fired: {found_rules}")
    for expected in ["G1", "G2", "G3", "G5", "G6"]:
        expect(expected in found_rules, f"expected {expected} to fire on the synthetic workspace")
    expect("G4" not in found_rules, "G4 must not fire on a schema-valid workspace")
    g6 = next(f for f in user_result["findings"] if "-G6-" in f["id"])
    expect((g6["status"], g6["alertDecision"]) == ("UNVERIFIED", "NEEDS_REVIEW"), "restated table")

    # A different value in an adjacent, identically labelled source row is a
    # real conflict. The same page with a section break is insufficient.
    paired = json.loads(json.dumps(user_ws))
    first_row = paired["evidence"][0]["quote"]
    second_row = "Proceeds allocated: 150 HK$ million"
    paired["evidence"][3].update(page=1, quote=second_row)
    paired["claims"][3]["text"] = second_row
    page = paired["documents"][0]["pages"][0]
    for separator, ocr, expected in [
        ("\n", None, ("CONTRADICTED", "YES")),
        ("\nTable 2: other investments\n", None, ("UNVERIFIED", "NEEDS_REVIEW")),
        ("\n\n", None, ("UNVERIFIED", "NEEDS_REVIEW")),
        ("\n", {"needsReview": True}, ("UNVERIFIED", "NEEDS_REVIEW")),
    ]:
        page.update(text=first_row + separator + second_row, ocr=ocr)
        payload = {**user_request, "workspace": paired}
        result = CLIENT.post("/analyze", json=payload).json()
        check_contract(result, payload)
        finding, = [f for f in result["findings"] if f.get("rule") == "G6"]
        expect((finding["status"], finding["alertDecision"]) == expected, f"G6 context: {separator!r}, {ocr}")

    # 3b. A claim citing evidence that does not exist is rejected by graph
    # validation (schema violation caught), never silently analysed.
    broken = json.loads(json.dumps(user_ws))
    broken["claims"][0]["evidenceIds"] = ["E-MISSING"]
    response = CLIENT.post("/analyze", json={**user_request, "workspace": broken})
    expect(response.status_code == 422, f"missing evidence -> HTTP {response.status_code}")

    # 4. Malformed requests are rejected, not crashed.
    bad = CLIENT.post("/analyze", json={"contractVersion": "nope"})
    expect(bad.status_code == 422, f"bad request -> HTTP {bad.status_code}")
    missing_key = json.loads(json.dumps(user_ws))
    del missing_key["claims"][0]["evidenceIds"]
    response = CLIENT.post("/analyze", json={**user_request, "workspace": missing_key})
    expect(response.status_code == 422, f"claim without evidenceIds key -> HTTP {response.status_code}")
    no_request_id = {**user_request, "requestId": "  "}
    response = CLIENT.post("/analyze", json=no_request_id)
    expect(response.status_code == 422, f"blank requestId -> HTTP {response.status_code}")

    # 5. Metric normalisation: spelling variants of one metric join one chain.
    fuzzy_ws = {
        "schemaVersion": "green-bond-v2",
        "issuers": [{"id": "I-FZ", "legalName": "Fuzzy Issuer"}],
        "bonds": [{
            "id": "B-FZ-1", "issuerId": "I-FZ", "name": "Fuzzy Bond",
            "isin": "HK0000FUZZY1", "identityStatus": "CONFIRMED",
            "identityNote": "",
        }],
        "documents": [{
            "id": "D-FZ-1", "issuerId": "I-FZ", "title": "Fuzzy report",
            "type": "ALLOCATION_REPORT", "publisher": "Fuzzy", "sourceUrl": "",
            "filename": "fuzzy.pdf", "sha256": "c" * 64,
            "publicationDate": "2024-08-31", "publicationPrecision": "DAY",
            "reportingPeriod": "2024", "importedAt": CREATED_AT,
            "pages": [
                {"number": 1, "text": "Proceeds Allocated: 100 HK$ million."},
                {"number": 2, "text": "allocated_proceeds: 120,000 HK$ thousand."},
            ],
            "origin": "UPLOAD",
        }],
        "documentBondLinks": [{
            "id": "L-FZ-1", "documentId": "D-FZ-1", "bondId": "B-FZ-1",
            "relationship": "REPORT_COVERS", "status": "CONFIRMED",
            "page": 1, "quote": "Proceeds Allocated: 100 HK$ million.",
        }],
        "claims": [
            {
                "id": "C-FZ-1", "issuerId": "I-FZ", "bondId": "B-FZ-1",
                "documentId": "D-FZ-1", "evidenceIds": ["E-FZ-1"],
                "text": "Proceeds Allocated: 100 HK$ million.",
                "eventType": "PROCEEDS_ALLOCATION", "scope": "BOND",
                "scopeDescription": "whole bond", "basis": "REPORTED_ACTUAL",
                "eventDate": "2023-06-30", "reportingPeriod": "FY2023",
                "metricName": "Proceeds Allocated", "valueRaw": "100",
                "unit": "HK$ million", "createdAt": CREATED_AT,
                "extractionMethod": "MANUAL",
            },
            {
                "id": "C-FZ-2", "issuerId": "I-FZ", "bondId": "B-FZ-1",
                "documentId": "D-FZ-1", "evidenceIds": ["E-FZ-2"],
                "text": "allocated_proceeds: 120,000 HK$ thousand.",
                "eventType": "PROCEEDS_ALLOCATION", "scope": "BOND",
                "scopeDescription": "whole bond", "basis": "REPORTED_ACTUAL",
                "eventDate": "2024-06-30", "reportingPeriod": "FY2024",
                "metricName": "allocated_proceeds", "valueRaw": "120,000",
                "unit": "HK$ thousand", "createdAt": CREATED_AT,
                "extractionMethod": "MANUAL",
            },
        ],
        "evidence": [
            {"id": "E-FZ-1", "documentId": "D-FZ-1", "page": 1,
             "quote": "Proceeds Allocated: 100 HK$ million."},
            {"id": "E-FZ-2", "documentId": "D-FZ-1", "page": 2,
             "quote": "allocated_proceeds: 120,000 HK$ thousand."},
        ],
        "reviews": [],
    }
    fuzzy_request = {
        "contractVersion": "sentinel-analysis-v1",
        "requestId": "run-fuzzy-metric-1",
        "createdAt": CREATED_AT,
        "mode": "DOCUMENT_REVIEW",
        "asOfDate": "2026-12-30",
        "workspace": fuzzy_ws,
    }
    response = CLIENT.post("/analyze", json=fuzzy_request)
    expect(response.status_code == 200, f"fuzzy analyze HTTP {response.status_code}")
    fuzzy_result = response.json()
    fuzzy_rules = sorted({f["id"].split("-")[1] for f in fuzzy_result["findings"]})
    expect(
        fuzzy_rules == ["G1"],
        f"spelling variants must join one chain and fire only G1, got {fuzzy_rules}",
    )
    g1 = next(f for f in fuzzy_result["findings"] if "-G1-" in f["id"])
    expect(
        set(g1["claimIds"]) == {"C-FZ-1", "C-FZ-2"},
        f"G1 must cite both spellings, got {g1['claimIds']}",
    )
    print(f"Fuzzy metric join: {len(fuzzy_result['findings'])} finding(s) -> {fuzzy_rules}")

    # 6. Out-of-enum claim fields are rejected server-side (422), like the client.
    for field, value in (("scope", "SPACESHIP"), ("eventType", "TEA_BREAK"), ("basis", "RUMOUR")):
        bad_ws = json.loads(json.dumps(fuzzy_ws))
        bad_ws["claims"][1][field] = value
        response = CLIENT.post("/analyze", json={**fuzzy_request, "workspace": bad_ws})
        expect(
            response.status_code == 422,
            f"{field}={value!r} must be rejected, got HTTP {response.status_code}",
        )
    print("Out-of-enum scope/eventType/basis rejected with 422")

    # 7. Server-side quote verification (G7): a quote absent from the cited
    # page text is flagged even though the payload bypassed client validation.
    mismatch_ws = json.loads(json.dumps(fuzzy_ws))
    mismatch_ws["evidence"][1]["quote"] = "This sentence never occurs on page 2."
    response = CLIENT.post("/analyze", json={**fuzzy_request, "workspace": mismatch_ws})
    expect(response.status_code == 200, f"mismatch analyze HTTP {response.status_code}")
    mismatch_result = response.json()
    g7 = next((f for f in mismatch_result["findings"] if "-G7-" in f["id"]), None)
    expect(g7 is not None, f"G7 must fire on a quote mismatch, got {mismatch_result['findings']}")
    expect(g7["status"] == "UNVERIFIED" and g7["alertDecision"] == "NEEDS_REVIEW", "G7 verdict")
    expect(
        mismatch_result["engine"]["quotesMismatched"] == 1
        and mismatch_result["engine"]["quotesChecked"] == 2,
        f"engine quote counts wrong: {mismatch_result['engine']}",
    )
    print(f"Quote mismatch (G7): {g7['id']}, engine counts {mismatch_result['engine']['quotesChecked']}/{mismatch_result['engine']['quotesMismatched']}")

    # 7b. Clean quotes: no G7 and quotesMismatched stays 0.
    clean = CLIENT.post("/analyze", json=fuzzy_request).json()
    expect(clean["engine"]["quotesMismatched"] == 0, "clean workspace must not mismatch quotes")
    expect(
        next((f for f in clean["findings"] if "-G7-" in f["id"]), None) is None,
        "G7 must not fire when every quote matches its page",
    )

    # 8. Commitment gap (G8): reported actual below a same-period commitment.
    gap_ws = json.loads(json.dumps(fuzzy_ws))
    gap_ws["claims"] = [
        {
            "id": "C-COMMIT-1", "issuerId": "I-FZ", "bondId": "B-FZ-1",
            "documentId": "D-FZ-1", "evidenceIds": ["E-FZ-1"],
            "text": "The issuer commits to allocating 100 HK$ million in FY2025.",
            "eventType": "PROCEEDS_ALLOCATION", "scope": "BOND",
            "scopeDescription": "whole bond", "basis": "COMMITMENT",
            "eventDate": "2025-06-30", "reportingPeriod": "FY2025",
            "metricName": "Proceeds allocated", "valueRaw": "100",
            "unit": "HK$ million", "createdAt": CREATED_AT,
            "extractionMethod": "MANUAL",
        },
        {
            "id": "C-ACTUAL-1", "issuerId": "I-FZ", "bondId": "B-FZ-1",
            "documentId": "D-FZ-1", "evidenceIds": ["E-FZ-2"],
            "text": "Proceeds allocated in FY2025: 80 HK$ million (reported actual).",
            "eventType": "PROCEEDS_ALLOCATION", "scope": "BOND",
            "scopeDescription": "whole bond", "basis": "REPORTED_ACTUAL",
            "eventDate": "2025-06-30", "reportingPeriod": "FY2025",
            "metricName": "Proceeds allocated", "valueRaw": "80",
            "unit": "HK$ million", "createdAt": CREATED_AT,
            "extractionMethod": "MANUAL",
        },
    ]
    gap_request = {**fuzzy_request, "requestId": "run-commitment-gap-1", "workspace": gap_ws}
    response = CLIENT.post("/analyze", json=gap_request)
    expect(response.status_code == 200, f"gap analyze HTTP {response.status_code}")
    gap_result = response.json()
    gap_rules = sorted({f["id"].split("-")[1] for f in gap_result["findings"]})
    expect("G8" in gap_rules, f"G8 must fire on a commitment gap, got {gap_rules}")
    expect("G6" not in gap_rules, f"mixed-basis group must not fire G6, got {gap_rules}")
    g8 = next(f for f in gap_result["findings"] if "-G8-" in f["id"])
    expect(g8["status"] == "UNVERIFIED" and g8["alertDecision"] == "NEEDS_REVIEW", "G8 verdict")
    print(f"Commitment gap (G8): {g8['id']}, rules {gap_rules}")

    # 8b. Commitment met or exceeded: no G8.
    gap_ws["claims"][1]["valueRaw"] = "110"
    response = CLIENT.post("/analyze", json={**gap_request, "workspace": gap_ws})
    met_rules = {f["id"].split("-")[1] for f in response.json()["findings"]}
    expect("G8" not in met_rules, f"G8 must not fire when the commitment is met, got {met_rules}")

    # 8c. G9: a period-over-period emissions change is informational, not a
    # contradiction. Synthetic workspace: one climate metric across two periods.
    ch_ws = json.loads(json.dumps(gap_ws))
    ch_ws["claims"] = [
        {
            **ch_ws["claims"][1],
            "id": "C-CH-1", "metricName": "Total GHG emissions",
            "text": "Total GHG emissions in FY2024: 500 tCO2e.",
            "reportingPeriod": "FY2024", "eventDate": "2024-06-30",
            "valueRaw": "500", "unit": "tCO2e",
        },
        {
            **ch_ws["claims"][1],
            "id": "C-CH-2", "metricName": "Total GHG emissions",
            "text": "Total GHG emissions in FY2025: 480 tCO2e.",
            "reportingPeriod": "FY2025", "eventDate": "2025-06-30",
            "valueRaw": "480", "unit": "tCO2e",
        },
    ]
    ch_req = {**fuzzy_request, "requestId": "run-period-change-1", "workspace": ch_ws}
    response = CLIENT.post("/analyze", json=ch_req)
    expect(response.status_code == 200, f"G9 analyze HTTP {response.status_code}")
    ch_result = response.json()
    g9s = [f for f in ch_result["findings"] if "-G9-" in f["id"]]
    expect(len(g9s) == 1, f"expected one G9 informational finding, got {len(g9s)}")
    expect(g9s[0]["status"] == "SUPPORTED" and g9s[0]["alertDecision"] == "NO", "G9 must be SUPPORTED / NO")
    expect("%" in g9s[0]["reason"] and "thay đổi" in g9s[0]["reason"], "G9 must report an informational change")
    expect(": -20 tCO2e (-4.00%)" in g9s[0]["reason"], "G9 must use the displayed tonne scale")
    expect(not any(f["alertDecision"] == "YES" for f in ch_result["findings"]), "G9 must never raise YES")
    # Moving from an earlier to a later period is not a contradiction (G6).
    expect(not any("-G6-" in f["id"] for f in ch_result["findings"]), "period change must not fire G6")
    print(f"Period change (G9): {g9s[0]['id']} -> {g9s[0]['status']} / {g9s[0]['alertDecision']}")

    # 9. Replay determinism: two identical pinned replay posts, byte-identical.
    first = CLIENT.post("/analyze", json=dev)
    second = CLIENT.post("/analyze", json=dev)
    expect(first.content == second.content, "repeated replay posts must be byte-identical")
    # FastAPI body hashes captured before the G6 / health change.
    for suffix, digest in {
        "": "e9b460737c91e81291013f3a9e7b5f7ffabb8a8fd2da796abc131653580fb25b",
        "_2023-01-15": "9179cb318bee3c36ee42a5c7e6b39b67e34dae95db6014c4234b49b5d97cd92a",
        "_2024-09-01": "6330b324b59866edb3b1acb0bcb2bc30ce59ce111d2dc3f3e9f36cbc9cdaebd5",
    }.items():
        request = load(BRIDGE / f"analysis_request_dev{suffix}.json")
        body = CLIENT.post("/analyze", json=request).content
        expect(hashlib.sha256(body).hexdigest() == digest, f"pinned DEV response changed: {suffix}")
    print("Replay determinism: repeated posts and all three pinned DEV bodies byte-identical")

    dump_dir = os.environ.get("VG_DUMP_DIR")
    if dump_dir:
        target = Path(dump_dir)
        target.mkdir(parents=True, exist_ok=True)
        (target / "user_result.json").write_text(
            json.dumps(user_result, ensure_ascii=False), encoding="utf-8"
        )
        (target / "user_workspace.json").write_text(
            json.dumps(user_ws, ensure_ascii=False), encoding="utf-8"
        )
        print(f"dumped user workspace/result to {target}")

    print("ALL SERVICE TESTS PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
