#!/usr/bin/env python3
"""Tests for build_graph.py (standard library unittest only).

Run from this directory:
    python test_build_graph.py
"""

from __future__ import annotations

import json
import unittest
from collections import Counter
from pathlib import Path
from typing import Any

from build_graph import (
    CONTRACT_VERSION,
    REQUIRED_NODE_FIELDS,
    SCHEMA_VERSION,
    GraphBuildError,
    build_graph,
)

HERE = Path(__file__).resolve().parent
BRIDGE = HERE.parent.parent / "05_Product_Bridge"

REQUEST_FILES = {
    "dev": BRIDGE / "analysis_request_dev.json",
    "2024": BRIDGE / "analysis_request_dev_2024-09-01.json",
    "2023": BRIDGE / "analysis_request_dev_2023-01-15.json",
}
GRAPH_FILES = {
    "dev": HERE / "graph_dev.json",
    "2024": HERE / "graph_2024-09-01.json",
    "2023": HERE / "graph_2023-01-15.json",
}

EXPECTED_NODE_COUNTS = {
    "dev": {
        "Issuer": 1,
        "Bond": 1,
        "Document": 5,
        "Link": 4,
        "Claim": 16,
        "Evidence": 16,
    },
    "2024": {
        "Issuer": 1,
        "Bond": 1,
        "Document": 4,
        "Link": 3,
        "Claim": 9,
        "Evidence": 9,
    },
    "2023": {
        "Issuer": 1,
        "Bond": 1,
        "Document": 2,
        "Link": 1,
        "Claim": 2,
        "Evidence": 2,
    },
}


def load_json(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


class TestBuildGraph(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.requests = {key: load_json(path) for key, path in REQUEST_FILES.items()}
        cls.graphs = {key: load_json(path) for key, path in GRAPH_FILES.items()}

    # --- contract / header -------------------------------------------------

    def test_header_and_versions(self) -> None:
        for key, graph in self.graphs.items():
            request = self.requests[key]
            with self.subTest(graph=key):
                self.assertEqual(graph["schemaVersion"], SCHEMA_VERSION)
                self.assertEqual(graph["contractVersion"], CONTRACT_VERSION)
                self.assertEqual(graph["contractVersion"], request["contractVersion"])
                self.assertEqual(graph["requestId"], request["requestId"])
                self.assertEqual(graph["asOfDate"], request["asOfDate"])
                self.assertEqual(graph["requestId"], f"run-dev-replay-{request['asOfDate']}")

    def test_unsupported_contract_version_is_rejected(self) -> None:
        bad_request = dict(self.requests["dev"])
        bad_request["contractVersion"] = "something-else"
        with self.assertRaises(GraphBuildError):
            build_graph(bad_request)

    # --- counts ------------------------------------------------------------

    def test_node_counts(self) -> None:
        for key, expected in EXPECTED_NODE_COUNTS.items():
            with self.subTest(graph=key):
                got = Counter(node["type"] for node in self.graphs[key]["nodes"])
                self.assertEqual(dict(got), expected)

    def test_dev_edge_counts(self) -> None:
        got = Counter(edge["type"] for edge in self.graphs["dev"]["edges"])
        self.assertEqual(
            dict(got),
            {
                "ISSUES": 1,
                "PUBLISHES": 5,
                "HAS_LINK": 4,
                "LINK_TARGETS": 4,
                "HAS_EVIDENCE": 16,
                "EVIDENCE_FOR": 16,
                "FROM_DOCUMENT": 16,
                "APPLIES_TO_BOND": 13,
                "SAME_METRIC_NEXT": 5,
            },
        )

    # --- graph integrity ---------------------------------------------------

    def test_no_orphan_ids(self) -> None:
        for key, graph in self.graphs.items():
            node_ids = [node["id"] for node in graph["nodes"]]
            node_id_set = set(node_ids)
            with self.subTest(graph=key):
                self.assertEqual(len(node_ids), len(node_id_set), "duplicate node ids")
                for node in graph["nodes"]:
                    self.assertIn(node["type"], REQUIRED_NODE_FIELDS)
                    self.assertTrue(node.get("label"), f"{node['id']} has empty label")
                    for field in REQUIRED_NODE_FIELDS[node["type"]]:
                        self.assertIn(field, node, f"{node['id']} lacks {field}")
                    for field in ("issuerId", "documentId", "bondId"):
                        value = node.get(field)
                        if value is not None:
                            self.assertIn(
                                value,
                                node_id_set,
                                f"{node['id']} references missing {field} {value}",
                            )
                    for evidence_id in node.get("evidenceIds", []):
                        self.assertIn(
                            evidence_id,
                            node_id_set,
                            f"{node['id']} references missing evidence {evidence_id}",
                        )
                for edge in graph["edges"]:
                    self.assertIn(edge["type"], {
                        "ISSUES", "PUBLISHES", "HAS_LINK", "LINK_TARGETS",
                        "HAS_EVIDENCE", "EVIDENCE_FOR", "FROM_DOCUMENT",
                        "APPLIES_TO_BOND", "SAME_METRIC_NEXT",
                    })
                    self.assertIn(edge["from"], node_id_set, f"orphan from: {edge}")
                    self.assertIn(edge["to"], node_id_set, f"orphan to: {edge}")

    def test_label_conventions(self) -> None:
        graph = self.graphs["dev"]
        nodes = {node["id"]: node for node in graph["nodes"]}
        workspace = self.requests["dev"]["workspace"]

        for issuer in workspace["issuers"]:
            self.assertEqual(nodes[issuer["id"]]["label"], issuer["legalName"])
        for document in workspace["documents"]:
            self.assertEqual(nodes[document["id"]]["label"], document["title"])
        for link in workspace["documentBondLinks"]:
            self.assertEqual(
                nodes[link["id"]]["label"],
                f"{link['documentId']} {link['relationship']} {link['bondId']}",
            )
        for claim in workspace["claims"]:
            self.assertEqual(nodes[claim["id"]]["label"], claim["text"])
            self.assertEqual(nodes[claim["id"]]["text"], claim["text"])
        for evidence in workspace["evidence"]:
            self.assertEqual(nodes[evidence["id"]]["label"], evidence["quote"])

    def test_claim_nullable_fields_are_preserved(self) -> None:
        graph = self.graphs["dev"]
        nodes = {node["id"]: node for node in graph["nodes"]}
        # C013/C015 have no bondId; C015 has no eventDate; C016 carries the
        # SOURCE_INCOMPLETE extraction uncertainty. No value may be invented.
        self.assertIsNone(nodes["C013"]["bondId"])
        self.assertIsNone(nodes["C015"]["bondId"])
        self.assertIsNone(nodes["C015"]["eventDate"])
        self.assertEqual(nodes["C016"]["extractionUncertainty"]["kind"], "SOURCE_INCOMPLETE")
        for claim in self.requests["dev"]["workspace"]["claims"]:
            if claim.get("extractionUncertainty") is None:
                self.assertIsNone(nodes[claim["id"]]["extractionUncertainty"])

    # --- SAME_METRIC_NEXT --------------------------------------------------

    def test_dev_same_metric_chains(self) -> None:
        edges = [
            edge for edge in self.graphs["dev"]["edges"]
            if edge["type"] == "SAME_METRIC_NEXT"
        ]
        self.assertEqual(len(edges), 5)

        grouped: dict[tuple[str, str, str | None], list[tuple[str, str]]] = {}
        for edge in edges:
            grouped.setdefault(
                (edge["metricName"], edge["scope"], edge["bondId"]), []
            ).append((edge["from"], edge["to"]))

        self.assertEqual(
            grouped,
            {
                ("Allocation status", "BOND", "B001"): [
                    ("C004", "C003"),
                    ("C003", "C001"),
                ],
                ("Bond proceeds allocated to T2 Concourse", "PROJECT", "B001"): [
                    ("C005", "C006"),
                ],
                ("Estimated annual energy savings", "PROJECT", "B001"): [
                    ("C007", "C009"),
                ],
                ("Estimated annual avoided emissions", "PROJECT", "B001"): [
                    ("C008", "C010"),
                ],
            },
        )
        # Total proceeds allocated (C002) stands alone, so it has no edge.
        for edge in edges:
            self.assertNotIn("C002", (edge["from"], edge["to"]))

    def test_2023_replay(self) -> None:
        graph = self.graphs["2023"]
        nodes = {node["id"]: node for node in graph["nodes"]}
        self.assertEqual(
            {node_id for node_id, node in nodes.items() if node["type"] == "Document"},
            {"D001", "D002"},
        )
        self.assertEqual(
            {node_id for node_id, node in nodes.items() if node["type"] == "Claim"},
            {"C013", "C015"},
        )
        self.assertEqual(
            [edge for edge in graph["edges"] if edge["type"] == "SAME_METRIC_NEXT"],
            [],
        )

    def test_2024_replay(self) -> None:
        graph = self.graphs["2024"]
        node_ids = {node["id"] for node in graph["nodes"]}
        documents = {
            node["id"] for node in graph["nodes"] if node["type"] == "Document"
        }
        claims = {node["id"] for node in graph["nodes"] if node["type"] == "Claim"}
        self.assertEqual(documents, {"D001", "D002", "D004", "D005"})
        self.assertEqual(len(claims), 9)
        for absent in (
            "D003", "C001", "C002", "C006", "C009", "C010", "C014", "C016",
        ):
            self.assertNotIn(absent, node_ids)

    # --- reproducibility ---------------------------------------------------

    def test_builder_reproduces_committed_graphs(self) -> None:
        for key, request in self.requests.items():
            with self.subTest(graph=key):
                self.assertEqual(build_graph(request), self.graphs[key])


if __name__ == "__main__":
    unittest.main(verbosity=2)
