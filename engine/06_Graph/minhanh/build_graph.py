#!/usr/bin/env python3
"""Build a Sentinel graph (sentinel-graph-v1) from an AnalysisRequest.

Usage:
    python build_graph.py --request <request.json> --out <graph.json>

Only the Python standard library is used. The builder reads no PDF and makes
no network requests; every value in the output comes from the request JSON.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

CONTRACT_VERSION = "sentinel-analysis-v1"
SCHEMA_VERSION = "sentinel-graph-v1"

# Claim enum members enforced server-side (mirrors baseproduct contracts.ts).
VALID_SCOPES = frozenset(
    {"BOND", "PROGRAMME", "PORTFOLIO", "ISSUER", "PROJECT", "UNKNOWN"}
)
VALID_EVENT_TYPES = frozenset(
    {"PROCEEDS_ALLOCATION", "REPORTING_EVIDENCE", "COMMITMENT_CHANGE_INCONSISTENCY"}
)
VALID_BASES = frozenset(
    {
        "COMMITMENT",
        "REPORTED_ACTUAL",
        "ESTIMATE",
        "REVIEW_OPINION",
        "SEARCH_OBSERVATION",
        "UNKNOWN",
    }
)


def metric_key(value: Any) -> str:
    """Deterministic normalisation used only for grouping, never for display.

    Lets "Proceeds Allocated" and "allocated_proceeds" join the same temporal
    chain: NFKC (maps CO₂ -> CO2, ligatures), casefold, separators and
    punctuation folded to single spaces. Verbatim claim text is always kept
    for finding reasons.
    """
    text = unicodedata.normalize("NFKC", str(value if value is not None else ""))
    text = text.casefold()
    text = re.sub(r"[_\-–—/\\|]+", " ", text)
    text = re.sub(r"[^\w\s]+", " ", text, flags=re.UNICODE)
    return " ".join(text.split())


def metric_group_key(value: Any) -> str:
    """Word-order-insensitive grouping key: sorted tokens of metric_key.

    "Proceeds Allocated" and "allocated_proceeds" share the token set and join
    one chain; "Total proceeds allocated" keeps the extra token "total" and
    stays a separate metric. Distinct metrics never merge because a merge
    requires the exact same token multiset.
    """
    return " ".join(sorted(metric_key(value).split()))

# Fields required in addition to id/type/label, per spec section 3.1.
REQUIRED_NODE_FIELDS: dict[str, tuple[str, ...]] = {
    "Issuer": (),
    "Bond": ("issuerId", "isin", "identityStatus"),
    "Document": ("issuerId", "docType", "publicationDate", "reportingPeriod"),
    "Link": ("documentId", "bondId", "relationship", "status", "page", "quote"),
    "Claim": (
        "documentId",
        "issuerId",
        "bondId",
        "scope",
        "scopeDescription",
        "basis",
        "eventType",
        "eventDate",
        "reportingPeriod",
        "metricName",
        "valueRaw",
        "unit",
        "text",
        "evidenceIds",
        "extractionUncertainty",
    ),
    "Evidence": ("documentId", "page", "quote"),
}


class GraphBuildError(ValueError):
    """Raised when the request or the produced graph violates the contract."""


def _node(node_id: str, node_type: str, label: Any, **fields: Any) -> dict[str, Any]:
    node: dict[str, Any] = {"id": node_id, "type": node_type, "label": label}
    node.update(fields)
    return node


def _edge(edge_type: str, source: str, target: str, **fields: Any) -> dict[str, Any]:
    edge: dict[str, Any] = {"type": edge_type, "from": source, "to": target}
    edge.update(fields)
    return edge


def _require_workspace_lists(workspace: dict[str, Any]) -> None:
    for key in (
        "issuers",
        "bonds",
        "documents",
        "documentBondLinks",
        "claims",
        "evidence",
    ):
        value = workspace.get(key)
        if not isinstance(value, list):
            raise GraphBuildError(
                f"Request workspace.{key} must be a list, got {type(value).__name__}."
            )


def _source_pages(workspace: dict[str, Any]) -> dict[tuple[str, Any], dict[str, Any]]:
    """Index pages with extracted text, retaining OCR provenance for G6.

    The client stores the extracted text layer on each document; carrying it
    into Evidence nodes lets the runtime re-verify quotes server-side (G7).
    """
    mapping: dict[tuple[str, Any], dict[str, Any]] = {}
    for document in workspace["documents"]:
        document_id = document.get("id")
        for page in document.get("pages") or []:
            if not isinstance(page, dict):
                continue
            text = page.get("text")
            if isinstance(document_id, str) and isinstance(text, str) and text:
                mapping[(document_id, page.get("number"))] = page
    return mapping


def _validate_claim_enums(workspace: dict[str, Any]) -> None:
    """Reject out-of-enum claim fields that the client schema also rejects."""
    checks = (
        ("scope", VALID_SCOPES),
        ("eventType", VALID_EVENT_TYPES),
        ("basis", VALID_BASES),
    )
    for claim in workspace["claims"]:
        claim_id = claim.get("id", "?")
        for field, allowed in checks:
            value = claim.get(field)
            if value is not None and value not in allowed:
                raise GraphBuildError(
                    f"Claim {claim_id} has {field} {value!r} outside the allowed enum "
                    f"{sorted(allowed)}."
                )


def _build_nodes(workspace: dict[str, Any]) -> list[dict[str, Any]]:
    nodes: list[dict[str, Any]] = []

    for issuer in workspace["issuers"]:
        nodes.append(_node(issuer["id"], "Issuer", issuer["legalName"]))

    for bond in workspace["bonds"]:
        # Spec 3.1 does not spell out a Bond label; the bond's product name is
        # the only human-readable label available in the request.
        nodes.append(
            _node(
                bond["id"],
                "Bond",
                bond["name"],
                issuerId=bond["issuerId"],
                isin=bond["isin"],
                identityStatus=bond["identityStatus"],
            )
        )

    for document in workspace["documents"]:
        nodes.append(
            _node(
                document["id"],
                "Document",
                document["title"],
                issuerId=document["issuerId"],
                docType=document["type"],
                publicationDate=document.get("publicationDate"),
                reportingPeriod=document["reportingPeriod"],
            )
        )

    for link in workspace["documentBondLinks"]:
        label = f"{link['documentId']} {link['relationship']} {link['bondId']}"
        nodes.append(
            _node(
                link["id"],
                "Link",
                label,
                documentId=link["documentId"],
                bondId=link["bondId"],
                relationship=link["relationship"],
                status=link["status"],
                page=link["page"],
                quote=link["quote"],
            )
        )

    for claim in workspace["claims"]:
        nodes.append(
            _node(
                claim["id"],
                "Claim",
                claim["text"],
                documentId=claim["documentId"],
                issuerId=claim["issuerId"],
                bondId=claim.get("bondId"),
                scope=claim["scope"],
                scopeDescription=claim["scopeDescription"],
                basis=claim["basis"],
                eventType=claim["eventType"],
                eventDate=claim.get("eventDate"),
                reportingPeriod=claim["reportingPeriod"],
                metricName=claim["metricName"],
                valueRaw=claim["valueRaw"],
                unit=claim["unit"],
                text=claim["text"],
                evidenceIds=list(claim["evidenceIds"]),
                extractionUncertainty=claim.get("extractionUncertainty"),
            )
        )

    source_pages = _source_pages(workspace)
    for evidence in workspace["evidence"]:
        node = _node(
            evidence["id"],
            "Evidence",
            evidence["quote"],
            documentId=evidence["documentId"],
            page=evidence["page"],
            quote=evidence["quote"],
        )
        page = source_pages.get((evidence["documentId"], evidence.get("page")))
        if page is not None:
            # Optional server-side quote verification input (rule G7).
            node["pageText"] = page["text"]
            if page.get("ocr") is not None:
                node["ocrSource"] = True
        nodes.append(node)

    return nodes


def _build_structural_edges(workspace: dict[str, Any]) -> list[dict[str, Any]]:
    edges: list[dict[str, Any]] = []

    for bond in workspace["bonds"]:
        edges.append(_edge("ISSUES", bond["issuerId"], bond["id"]))

    for document in workspace["documents"]:
        edges.append(_edge("PUBLISHES", document["issuerId"], document["id"]))

    for link in workspace["documentBondLinks"]:
        edges.append(_edge("HAS_LINK", link["documentId"], link["id"]))
        edges.append(
            _edge("LINK_TARGETS", link["id"], link["bondId"], status=link["status"])
        )

    for evidence in workspace["evidence"]:
        edges.append(_edge("HAS_EVIDENCE", evidence["documentId"], evidence["id"]))

    for claim in workspace["claims"]:
        for evidence_id in claim["evidenceIds"]:
            edges.append(_edge("EVIDENCE_FOR", evidence_id, claim["id"]))
        edges.append(_edge("FROM_DOCUMENT", claim["id"], claim["documentId"]))
        bond_id = claim.get("bondId")
        if bond_id is not None:
            edges.append(_edge("APPLIES_TO_BOND", claim["id"], bond_id))

    return edges


def _build_same_metric_edges(workspace: dict[str, Any]) -> list[dict[str, Any]]:
    """Link consecutive claims in each (metricKey, scope, bondId, eventType) group.

    Claims are grouped by the normalised metric group key so spelling variants
    of one metric ("Proceeds Allocated" vs "allocated_proceeds") form one
    temporal chain. Claims without an eventDate are left out of the temporal
    backbone. The edge keeps a verbatim metric name (from the earliest claim)
    for display.
    """
    groups: dict[tuple[Any, Any, Any, Any], list[dict[str, Any]]] = {}
    for claim in workspace["claims"]:
        if claim.get("eventDate") is None:
            continue
        key = (
            metric_group_key(claim.get("metricName")),
            claim.get("scope"),
            claim.get("bondId"),
            claim.get("eventType"),
        )
        groups.setdefault(key, []).append(claim)

    edges: list[dict[str, Any]] = []
    for (_metric_key, scope, bond_id, _event_type), claims in groups.items():
        ordered = sorted(
            claims,
            key=lambda c: (
                c["eventDate"],
                c.get("reportingPeriod") or "",
                c["id"],
            ),
        )
        display_metric = ordered[0].get("metricName")
        for earlier, later in zip(ordered, ordered[1:]):
            edges.append(
                _edge(
                    "SAME_METRIC_NEXT",
                    earlier["id"],
                    later["id"],
                    metricName=display_metric,
                    scope=scope,
                    bondId=bond_id,
                )
            )
    return edges


def validate_graph(graph: dict[str, Any]) -> dict[str, Any]:
    """Fail loudly if node ids are duplicated or an edge points at a missing node."""
    seen: set[str] = set()
    for node in graph["nodes"]:
        node_id = node.get("id")
        node_type = node.get("type")
        if not node_id:
            raise GraphBuildError(f"Node without id: {node!r}")
        if node_type not in REQUIRED_NODE_FIELDS:
            raise GraphBuildError(f"Node {node_id} has unknown type {node_type!r}.")
        if node_id in seen:
            raise GraphBuildError(f"Duplicate node id {node_id}.")
        seen.add(node_id)
        for field in REQUIRED_NODE_FIELDS[node_type]:
            if field not in node:
                raise GraphBuildError(
                    f"Node {node_id} ({node_type}) missing required field {field!r}."
                )
    for node in graph["nodes"]:
        for field in ("issuerId", "documentId", "bondId"):
            value = node.get(field)
            if value is not None and field in node and value not in seen:
                raise GraphBuildError(
                    f"Node {node['id']} references missing node {value!r} via {field}."
                )
        evidence_ids = node.get("evidenceIds")
        if evidence_ids is not None:
            for evidence_id in evidence_ids:
                if evidence_id not in seen:
                    raise GraphBuildError(
                        f"Node {node['id']} references missing evidence {evidence_id!r}."
                    )

    for edge in graph["edges"]:
        edge_type = edge.get("type")
        source = edge.get("from")
        target = edge.get("to")
        if not edge_type:
            raise GraphBuildError(f"Edge without type: {edge!r}")
        if source not in seen:
            raise GraphBuildError(
                f"Edge {edge_type} starts at missing node {source!r}."
            )
        if target not in seen:
            raise GraphBuildError(
                f"Edge {edge_type} ends at missing node {target!r}."
            )
    return graph


def build_graph(request: dict[str, Any]) -> dict[str, Any]:
    """Return a sentinel-graph-v1 graph for one AnalysisRequest."""
    if not isinstance(request, dict):
        raise GraphBuildError("Request must be a JSON object.")
    if request.get("contractVersion") != CONTRACT_VERSION:
        raise GraphBuildError(
            "Unsupported contractVersion: expected "
            f"{CONTRACT_VERSION!r}, got {request.get('contractVersion')!r}."
        )
    if "requestId" not in request:
        raise GraphBuildError("Request is missing requestId.")
    if "asOfDate" not in request:
        raise GraphBuildError("Request is missing asOfDate.")
    workspace = request.get("workspace")
    if not isinstance(workspace, dict):
        raise GraphBuildError("Request workspace must be an object.")
    _require_workspace_lists(workspace)
    _validate_claim_enums(workspace)

    nodes = _build_nodes(workspace)
    edges = _build_structural_edges(workspace) + _build_same_metric_edges(workspace)

    graph = {
        "schemaVersion": SCHEMA_VERSION,
        "contractVersion": request["contractVersion"],
        "requestId": request["requestId"],
        "asOfDate": request["asOfDate"],
        "nodes": nodes,
        "edges": edges,
    }
    return validate_graph(graph)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Build a sentinel-graph-v1 graph from an AnalysisRequest JSON."
    )
    parser.add_argument("--request", required=True, help="Path to the request JSON.")
    parser.add_argument("--out", required=True, help="Path to write the graph JSON.")
    args = parser.parse_args(argv)

    request_path = Path(args.request)
    out_path = Path(args.out)

    try:
        with request_path.open("r", encoding="utf-8") as handle:
            request = json.load(handle)
        graph = build_graph(request)
    except (OSError, json.JSONDecodeError, GraphBuildError) as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 1

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8", newline="\n") as handle:
        json.dump(graph, handle, ensure_ascii=False, indent=2)
        handle.write("\n")

    print(
        f"Wrote {out_path}: {len(graph['nodes'])} nodes, "
        f"{len(graph['edges'])} edges."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
