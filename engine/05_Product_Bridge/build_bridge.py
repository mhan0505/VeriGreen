"""Build the importable DEV evidence pack from pinned PDFs and lead-verified metadata.

This reads only the pinned source PDFs, their manifests and the bridge CSVs in
this folder. It never reads student submissions or review decisions. Outputs
are DEV data for product integration; they are not the evaluation gold set.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
import unicodedata
from datetime import date, datetime, timezone
from pathlib import Path

import pymupdf

OUT = Path(__file__).resolve().parent
ROOT = OUT.parent
DEFAULT_AS_OF = "2025-12-31"
SCHEMA_VERSION = "green-bond-v2"
SCOPES = {"BOND", "PROGRAMME", "PORTFOLIO", "ISSUER", "PROJECT", "UNKNOWN"}
BASES = {"COMMITMENT", "REPORTED_ACTUAL", "ESTIMATE", "REVIEW_OPINION", "SEARCH_OBSERVATION", "UNKNOWN"}
EVENT_TYPES = {"PROCEEDS_ALLOCATION", "REPORTING_EVIDENCE", "COMMITMENT_CHANGE_INCONSISTENCY"}
LINK_RELATIONSHIPS = {"TERMS_FOR", "FRAMEWORK_APPLIES_TO", "REVIEW_COVERS", "REPORT_COVERS"}
LINK_STATUSES = {"CONFIRMED", "NEEDS_REVIEW", "REJECTED"}


def norm(text: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", text).split())


def read_csv(name: str) -> list[dict[str, str]]:
    with (OUT / name).open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def fail(message: str) -> None:
    raise SystemExit(message)


def parse_date(value: str, label: str) -> datetime:
    if not value:
        fail(f"{label}: empty date")
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        fail(f"{label}: not YYYY-MM-DD: {value}")


def load_manifests() -> dict[str, dict[str, str]]:
    sources: dict[str, dict[str, str]] = {}
    for manifest in [
        ROOT / "01_Tai_lieu_chung/Day2_AAHK/source_manifest.csv",
        ROOT / "01_Tai_lieu_chung/Day3_AAHK/source_manifest.csv",
    ]:
        with manifest.open(encoding="utf-8-sig", newline="") as stream:
            for row in csv.DictReader(stream):
                # Day 3's manifest repeats D001-D003 only as a hash index; the
                # pinned copies live in Day 2's folder. Keep the first entry.
                if row["doc_id"] in sources:
                    continue
                row["_manifest_dir"] = str(manifest.parent)
                sources[row["doc_id"]] = row
    return sources


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--as-of", default=DEFAULT_AS_OF, help="Replay cutoff (YYYY-MM-DD)")
    as_of = parser.parse_args().as_of
    try:
        if date.fromisoformat(as_of).isoformat() != as_of:
            raise ValueError
    except ValueError:
        parser.error("--as-of must be YYYY-MM-DD")
    is_default = as_of == DEFAULT_AS_OF
    pack_cutoff = as_of if is_default else DEFAULT_AS_OF
    build_time = datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    documents_csv = {row["doc_id"]: row for row in read_csv("verified_documents.csv")}
    bonds_csv = read_csv("verified_bonds.csv")
    claims_csv = read_csv("claims_dev.csv")
    links_csv = read_csv("links_dev.csv")
    sources = load_manifests()

    evidence_manifest = {
        row["name"]: row
        for row in json.loads((OUT / "web_evidence/manifest.json").read_text(encoding="utf-8"))
    }

    # Issuers and bonds: keep the pack to the one verified issuer and bond.
    issuers: list[dict[str, str]] = []
    bonds: list[dict[str, str]] = []
    for row in bonds_csv:
        if row["identity_status"] != "CONFIRMED":
            fail(f"Bond {row['bond_id']} is not CONFIRMED; do not ship it as verified.")
        if row["issuer_id"] not in {item["id"] for item in issuers}:
            issuers.append({"id": row["issuer_id"], "legalName": row["issuer_legal_name"]})
        bonds.append(
            {
                "id": row["bond_id"],
                "issuerId": row["issuer_id"],
                "name": row["bond_name"],
                "isin": row["isin"],
                "identityStatus": row["identity_status"],
                "identityNote": (
                    f"{row['notes']} Evidence: {row['identity_evidence_location']}; "
                    f"{row['identity_evidence_url']}"
                ),
            }
        )
    if not issuers or not bonds:
        fail("The pack needs at least one verified issuer and bond.")

    documents: list[dict[str, object]] = []
    page_texts: dict[str, list[str]] = {}
    for doc_id, row in documents_csv.items():
        source = sources.get(doc_id)
        if not source:
            fail(f"{doc_id}: no pinned source manifest entry")
        path = Path(source["_manifest_dir"]) / source["filename"]
        if not path.exists():
            fail(f"{doc_id}: pinned PDF missing: {path}")
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        if digest != source["sha256"]:
            fail(f"{doc_id}: SHA-256 does not match the pinned manifest")
        with pymupdf.open(path) as pdf:
            pages = [page.get_text() for page in pdf]
        if str(len(pages)) != source["pdf_pages"]:
            fail(f"{doc_id}: page count changed ({len(pages)} != {source['pdf_pages']})")
        page_texts[doc_id] = pages

        publication = parse_date(row["publication_time"], f"{doc_id} publication_time")
        if publication.date().isoformat() > pack_cutoff:
            fail(f"{doc_id}: publication date is after the DEV pack cutoff")
        if row["publication_time_precision"] != "DAY":
            fail(f"{doc_id}: only DAY precision is supported by the current product contract")
        for ref in filter(None, (item.strip() for item in row["evidence_refs"].split(";"))):
            if ref not in evidence_manifest:
                fail(f"{doc_id}: missing saved web evidence {ref}")

        documents.append(
            {
                "id": doc_id,
                "issuerId": next(item["id"] for item in issuers),
                "title": row["title"],
                "type": row["doc_type"],
                "publisher": row["publisher"],
                "sourceUrl": row["source_url"],
                "filename": row["filename"],
                "sha256": digest,
                "publicationDate": row["publication_time"],
                "publicationPrecision": "DAY",
                "reportingPeriod": row["reporting_period"],
                "importedAt": build_time,
                "pages": [{"number": index + 1, "text": text} for index, text in enumerate(pages)],
                "pdfPath": "/pilot/" + row["filename"],
                "origin": "PINNED_PILOT",
            }
        )

    doc_by_id = {doc["id"]: doc for doc in documents}
    bond_by_id = {bond["id"]: bond for bond in bonds}

    evidence: list[dict[str, object]] = []
    claims: list[dict[str, object]] = []
    claim_ids: set[str] = set()
    for index, row in enumerate(claims_csv, start=1):
        claim_id = row["claim_id"]
        if claim_id in claim_ids:
            fail(f"Duplicate claim id: {claim_id}")
        claim_ids.add(claim_id)
        doc = doc_by_id.get(row["doc_id"])
        if not doc:
            fail(f"{claim_id}: unknown document {row['doc_id']}")
        if row["scope"] not in SCOPES:
            fail(f"{claim_id}: invalid scope {row['scope']}")
        if row["basis"] not in BASES:
            fail(f"{claim_id}: invalid basis {row['basis']}")
        if row["event_type"] not in EVENT_TYPES:
            fail(f"{claim_id}: invalid event type {row['event_type']}")
        if not row["claim_text"].strip() or not row["scope_description"].strip():
            fail(f"{claim_id}: empty claim text or scope description")
        if row["scope"] == "BOND" and not row["bond_id"]:
            # The product validates this too; infer only when the claim's
            # document is linked to exactly one bond.
            linked = [link["bond_id"] for link in links_csv if link["doc_id"] == row["doc_id"]]
            if len(linked) != 1:
                fail(f"{claim_id}: bond-scoped claim needs exactly one linked bond")
            bond_id: str | None = linked[0]
        else:
            bond_id = row["bond_id"] or None
        if bond_id and bond_id not in bond_by_id:
            fail(f"{claim_id}: unknown bond {bond_id}")

        page_number = int(row["evidence_page"])
        if page_number < 1 or page_number > len(page_texts[row["doc_id"]]):
            fail(f"{claim_id}: evidence page out of range")
        page_text = norm(page_texts[row["doc_id"]][page_number - 1])
        quote = row["evidence_quote"]
        if norm(quote) not in page_text:
            fail(f"{claim_id}: quote not found on {row['doc_id']} PDF page {page_number}")

        if row["event_date"]:
            event_date = parse_date(row["event_date"], f"{claim_id} event_date").date().isoformat()
            if event_date > pack_cutoff:
                fail(f"{claim_id}: event date after DEV pack cutoff")
        else:
            event_date = None

        evidence_id = f"EV{index:03d}"
        evidence.append({"id": evidence_id, "documentId": row["doc_id"], "page": page_number, "quote": quote})
        claim: dict[str, object] = {
            "id": claim_id,
            "issuerId": doc["issuerId"],
            "bondId": bond_id,
            "documentId": row["doc_id"],
            "evidenceIds": [evidence_id],
            "text": row["claim_text"],
            "eventType": row["event_type"],
            "scope": row["scope"],
            "scopeDescription": row["scope_description"],
            "basis": row["basis"],
            "eventDate": event_date,
            "reportingPeriod": row["reporting_period"],
            "metricName": row["metric_name"],
            "valueRaw": row["value_raw"],
            "unit": row["unit"],
            "createdAt": build_time,
            "extractionMethod": "MANUAL",
        }
        if row["uncertainty_kind"]:
            claim["extractionUncertainty"] = {
                "kind": row["uncertainty_kind"],
                "reason": row["uncertainty_reason"],
            }
        claims.append(claim)

    links: list[dict[str, object]] = []
    link_ids: set[str] = set()
    for row in links_csv:
        link_id = row["link_id"]
        if link_id in link_ids:
            fail(f"Duplicate link id: {link_id}")
        link_ids.add(link_id)
        if row["relationship"] not in LINK_RELATIONSHIPS:
            fail(f"{link_id}: invalid relationship")
        if row["status"] not in LINK_STATUSES:
            fail(f"{link_id}: invalid status")
        if row["doc_id"] not in doc_by_id or row["bond_id"] not in bond_by_id:
            fail(f"{link_id}: unknown document or bond")
        if doc_by_id[row["doc_id"]]["issuerId"] != bond_by_id[row["bond_id"]]["issuerId"]:
            fail(f"{link_id}: issuer mismatch")
        page_number = int(row["page"])
        if not 1 <= page_number <= len(page_texts[row["doc_id"]]):
            fail(f"{link_id}: link page out of range")
        if norm(row["quote"]) not in norm(page_texts[row["doc_id"]][page_number - 1]):
            fail(f"{link_id}: link quote not found on page")
        links.append(
            {
                "id": link_id,
                "documentId": row["doc_id"],
                "bondId": row["bond_id"],
                "relationship": row["relationship"],
                "status": row["status"],
                "page": page_number,
                "quote": row["quote"],
            }
        )

    workspace = {
        "schemaVersion": SCHEMA_VERSION,
        "issuers": issuers,
        "bonds": bonds,
        "documents": documents,
        "documentBondLinks": links,
        "claims": claims,
        "evidence": evidence,
        "reviews": [],
    }

    # Replay requests are slices of the same DEV workspace, so keep the
    # published workspace's record timestamps when it already exists. This
    # makes a product "Export analysis input" workspace match exactly for all
    # three dates; only requestId and request-level createdAt differ.
    if not is_default:
        published = OUT / "workspace_dev.json"
        if published.exists():
            existing = json.loads(published.read_text(encoding="utf-8"))
            imported_at = {doc["id"]: doc["importedAt"] for doc in existing.get("documents", [])}
            created_at = {claim["id"]: claim["createdAt"] for claim in existing.get("claims", [])}
            for doc in documents:
                if doc["id"] in imported_at:
                    doc["importedAt"] = imported_at[doc["id"]]
            for claim in claims:
                if claim["id"] in created_at:
                    claim["createdAt"] = created_at[claim["id"]]

    # Match the product: inclusion is based on publication, never event date.
    included_docs = [doc for doc in documents if doc["publicationDate"] <= as_of]
    included_doc_ids = {doc["id"] for doc in included_docs}
    request = {
        "contractVersion": "sentinel-analysis-v1",
        "requestId": f"run-dev-replay-{as_of}",
        "createdAt": build_time,
        "mode": "HISTORICAL_REPLAY",
        "asOfDate": as_of,
        "workspace": {
            **workspace,
            "documents": included_docs,
            "claims": [claim for claim in claims if claim["documentId"] in included_doc_ids],
            "evidence": [item for item in evidence if item["documentId"] in included_doc_ids],
            "documentBondLinks": [link for link in links if link["documentId"] in included_doc_ids],
            "reviews": [],
        },
    }
    expected_counts = {
        "2025-12-31": (5, 16),
        "2024-09-01": (4, 9),
        "2023-01-15": (2, 2),
    }
    if as_of in expected_counts:
        actual = (len(included_docs), len(request["workspace"]["claims"]))
        if actual != expected_counts[as_of]:
            fail(f"{as_of}: expected {expected_counts[as_of]} documents/claims, got {actual}")

    request_name = "analysis_request_dev.json" if is_default else f"analysis_request_dev_{as_of}.json"
    (OUT / request_name).write_text(
        json.dumps(request, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"Built {request_name}: {len(included_docs)} documents, {len(request['workspace']['claims'])} claims.")
    if not is_default:
        return

    (OUT / "workspace_dev.json").write_text(
        json.dumps(workspace, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    summary = {
        "built_at": build_time,
        "schema_version": SCHEMA_VERSION,
        "as_of_date": as_of,
        "usage": "DEV integration pack; not evaluation gold and not a verified absence/presence conclusion.",
        "counts": {
            "issuers": len(issuers),
            "bonds": len(bonds),
            "documents": len(documents),
            "claims": len(claims),
            "evidence": len(evidence),
            "document_bond_links": len(links),
            "reviews": 0,
        },
        "documents": [
            {
                "doc_id": doc["id"],
                "filename": doc["filename"],
                "publication_date": doc["publicationDate"],
                "precision": doc["publicationPrecision"],
                "time_basis": documents_csv[doc["id"]]["time_basis"],
                "sha256": doc["sha256"],
            }
            for doc in documents
        ],
        "replay": {
            "as_of": as_of,
            "included_documents": sorted(included_doc_ids),
            "claims": len(request["workspace"]["claims"]),
        },
        "checks": [
            "source SHA-256 matches the pinned manifests",
            "page counts match the pinned manifests",
            "every evidence and link quote occurs on its cited PDF page",
            "each publication date cites a saved web evidence snapshot in web_evidence/manifest.json (the date itself is stated in verified_documents.csv)",
            "claim and link IDs are unique and references resolve",
            "human reviews are empty; this pack is not gold",
        ],
    }
    (OUT / "bridge_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(
        f"Built workspace_dev.json: {len(documents)} documents, {len(claims)} claims, "
        f"{len(links)} links, {len(evidence)} evidence rows. Replay includes "
        f"{len(included_docs)} documents."
    )


if __name__ == "__main__":
    try:
        main()
    except BrokenPipeError:
        sys.exit(0)
