#!/usr/bin/env python3
"""B3 tests: 6 cases from FinGraph_GreenBond_Data/06_Graph/README.md section 4.4.

Run with:  python test_run_rules.py

The tests execute the real CLI (run_rules.py) on the real graph files shipped by
Minh Anh and read the checked-in result files; expected claim/evidence IDs are
compared as sets, as the spec requires.
"""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

BASE = Path(__file__).resolve().parent
GRAPH_DIR = BASE.parent / "minhanh"
SCRIPT = BASE / "run_rules.py"

GRAPH_DEV = GRAPH_DIR / "graph_dev.json"
GRAPH_2024 = GRAPH_DIR / "graph_2024-09-01.json"
GRAPH_2023 = GRAPH_DIR / "graph_2023-01-15.json"

RESULT_DEV = BASE / "analysis_result_dev.json"
RESULT_2024 = BASE / "analysis_result_dev_2024-09-01.json"
RESULT_2023 = BASE / "analysis_result_dev_2023-01-15.json"

CONTRACT = "sentinel-analysis-v1"

# Expected findings for graph_dev.json (spec 4.2). IDs are compared as sets.
DEV_EXPECTED = {
    "F-R1-B001": {
        "claimIds": {"C004", "C003", "C001", "C002"},
        "evidenceIds": {"EV004", "EV003", "EV001", "EV002"},
        "status": "SUPPORTED",
        "alertDecision": "NO",
    },
    "F-R2-B001": {
        "claimIds": {"C005", "C006"},
        "evidenceIds": {"EV005", "EV006"},
        "status": "SUPPORTED",
        "alertDecision": "NO",
    },
    "F-R3-B001": {
        "claimIds": {"C007", "C009", "C008", "C010"},
        "evidenceIds": {"EV007", "EV009", "EV008", "EV010"},
        "status": "SUPPORTED",
        "alertDecision": "NO",
    },
    "F-R4-B001": {
        "claimIds": {"C011", "C012", "C001", "C002"},
        "evidenceIds": {"EV011", "EV012", "EV001", "EV002"},
        "status": "UNVERIFIED",
        "alertDecision": "NEEDS_REVIEW",
    },
}

EXPECTED_ORDER = ["F-R1-B001", "F-R2-B001", "F-R3-B001", "F-R4-B001"]


def read_json(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def run_cli(graph_path: Path, out_path: Path) -> dict:
    """Run the real CLI and return the parsed AnalysisResult."""
    proc = subprocess.run(
        [sys.executable, str(SCRIPT), "--graph", str(graph_path), "--out", str(out_path)],
        cwd=str(BASE),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if proc.returncode != 0:
        raise AssertionError(
            f"run_rules.py thất bại (exit {proc.returncode}): {proc.stderr}"
        )
    return read_json(out_path)


def graph_ids(graph: dict) -> tuple[set[str], set[str]]:
    claim_ids = {n["id"] for n in graph.get("nodes", []) if n.get("type") == "Claim"}
    evidence_ids = {
        n["id"] for n in graph.get("nodes", []) if n.get("type") == "Evidence"
    }
    return claim_ids, evidence_ids


class RunRulesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._tmp = tempfile.TemporaryDirectory()
        cls.tmp_dir = Path(cls._tmp.name)
        # Run the CLI once on each real graph; tests 1, 2, 3 and 6 use these.
        cls.runs = {
            "dev": run_cli(GRAPH_DEV, cls.tmp_dir / "dev.json"),
            "2024": run_cli(GRAPH_2024, cls.tmp_dir / "2024.json"),
            "2023": run_cli(GRAPH_2023, cls.tmp_dir / "2023.json"),
        }
        cls.graphs = {
            "dev": read_json(GRAPH_DEV),
            "2024": read_json(GRAPH_2024),
            "2023": read_json(GRAPH_2023),
        }

    @classmethod
    def tearDownClass(cls) -> None:
        cls._tmp.cleanup()

    # 1. DEV 16 claim -> exactly 4 findings as in table 4.2.
    def test_01_dev_has_expected_four_findings(self) -> None:
        graph = self.graphs["dev"]
        claim_ids, _ = graph_ids(graph)
        self.assertEqual(len(claim_ids), 16, "graph_dev phải có 16 claim")

        result = self.runs["dev"]
        self.assertEqual(result["contractVersion"], CONTRACT)
        self.assertEqual(result["requestId"], "run-dev-replay-2025-12-31")
        findings = result["findings"]
        self.assertEqual(len(findings), 4)
        self.assertEqual(
            [f["id"] for f in findings],
            EXPECTED_ORDER,
            "findings phải đúng thứ tự R1 → R4",
        )
        self.assertEqual(
            {f["id"] for f in findings}, set(DEV_EXPECTED)
        )
        for finding in findings:
            expected = DEV_EXPECTED[finding["id"]]
            self.assertEqual(set(finding["claimIds"]), expected["claimIds"], finding["id"])
            self.assertEqual(
                set(finding["evidenceIds"]), expected["evidenceIds"], finding["id"]
            )
            self.assertEqual(finding["status"], expected["status"], finding["id"])
            self.assertEqual(
                finding["alertDecision"], expected["alertDecision"], finding["id"]
            )
            # The mandatory wording/format checks from spec 4.2.
            self.assertTrue(finding["reason"])
            self.assertTrue(finding["nextAction"])

        r1 = next(f for f in findings if f["id"] == "F-R1-B001")
        self.assertIn("2025-03-31", r1["reason"])
        r2 = next(f for f in findings if f["id"] == "F-R2-B001")
        self.assertIn("6,051", r2["reason"])
        self.assertIn("6,177", r2["reason"])
        self.assertIn("+126", r2["reason"])
        self.assertIn("+2.1%", r2["reason"])
        r3 = next(f for f in findings if f["id"] == "F-R3-B001")
        self.assertIn("45,000", r3["reason"])
        self.assertIn("17,500", r3["reason"])
        self.assertIn("17,100", r3["reason"])
        self.assertIn("-400", r3["reason"])
        self.assertIn("-2.3%", r3["reason"])
        # No emission-factor claim exists in this pack, so no CLP factor sentence.
        self.assertNotIn("hệ số phát thải CLP", r3["reason"])
        r4 = next(f for f in findings if f["id"] == "F-R4-B001")
        self.assertEqual(r4["status"], "UNVERIFIED")
        self.assertEqual(r4["alertDecision"], "NEEDS_REVIEW")

    # 2. 2024-09-01 graph -> only F-R4-B001.
    def test_02_2024_only_r4_centered_on_c003(self) -> None:
        result = self.runs["2024"]
        self.assertEqual(result["contractVersion"], CONTRACT)
        self.assertEqual(result["requestId"], "run-dev-replay-2024-09-01")
        findings = result["findings"]
        self.assertEqual(len(findings), 1)
        finding = findings[0]
        self.assertEqual(finding["id"], "F-R4-B001")
        self.assertEqual(set(finding["claimIds"]), {"C011", "C012", "C003"})
        self.assertEqual(set(finding["evidenceIds"]), {"EV011", "EV012", "EV003"})
        self.assertEqual(finding["status"], "UNVERIFIED")
        self.assertEqual(finding["alertDecision"], "NEEDS_REVIEW")

    # 3. 2023-01-15 graph -> findings == [].
    def test_03_2023_has_no_findings(self) -> None:
        result = self.runs["2023"]
        self.assertEqual(result["contractVersion"], CONTRACT)
        self.assertEqual(result["requestId"], "run-dev-replay-2023-01-15")
        self.assertEqual(result["findings"], [])

    # 4. Empty graph -> findings == [].
    def test_04_empty_graph_has_no_findings(self) -> None:
        empty_graph = {
            "schemaVersion": "sentinel-graph-v1",
            "contractVersion": CONTRACT,
            "requestId": "run-empty-graph",
            "asOfDate": None,
            "nodes": [],
            "edges": [],
        }
        graph_path = self.tmp_dir / "graph_empty.json"
        graph_path.write_text(
            json.dumps(empty_graph, ensure_ascii=False), encoding="utf-8"
        )
        result = run_cli(graph_path, self.tmp_dir / "empty_result.json")
        self.assertEqual(result["findings"], [])
        self.assertEqual(result["contractVersion"], CONTRACT)
        self.assertEqual(result["requestId"], "run-empty-graph")

    # 5. DEV copy with EV006 node + edges removed -> F-R2-B001 UNVERIFIED.
    def test_05_missing_evidence_downgrades_r2(self) -> None:
        graph = read_json(GRAPH_DEV)
        graph["nodes"] = [n for n in graph["nodes"] if n.get("id") != "EV006"]
        graph["edges"] = [
            e
            for e in graph["edges"]
            if e.get("from") != "EV006" and e.get("to") != "EV006"
        ]
        graph_path = self.tmp_dir / "graph_dev_no_ev006.json"
        graph_path.write_text(json.dumps(graph, ensure_ascii=False), encoding="utf-8")

        result = run_cli(graph_path, self.tmp_dir / "dev_no_ev006.json")
        findings = {f["id"]: f for f in result["findings"]}
        self.assertIn("F-R2-B001", findings)
        r2 = findings["F-R2-B001"]
        self.assertEqual(r2["status"], "UNVERIFIED")
        self.assertEqual(r2["alertDecision"], "NEEDS_REVIEW")
        self.assertEqual(set(r2["claimIds"]), {"C005", "C006"})
        # Missing evidence must not leak into output; EV005 remains valid.
        self.assertEqual(set(r2["evidenceIds"]), {"EV005"})
        self.assertIn("C006", r2["reason"])

        # Other findings are unaffected by removing EV006.
        self.assertEqual(findings["F-R1-B001"]["status"], "SUPPORTED")
        self.assertEqual(findings["F-R3-B001"]["status"], "SUPPORTED")
        self.assertEqual(findings["F-R4-B001"]["status"], "UNVERIFIED")

        # Every evidence ID still exists in the modified graph.
        _, evidence_ids = graph_ids(graph)
        for finding in result["findings"]:
            self.assertTrue(set(finding["evidenceIds"]) <= evidence_ids, finding["id"])

    # 6. All IDs exist in the graph; contractVersion/requestId match the graph.
    def test_06_ids_and_contract_fields_match_graphs(self) -> None:
        cases = (
            ("dev", RESULT_DEV, GRAPH_DEV),
            ("2024", RESULT_2024, GRAPH_2024),
            ("2023", RESULT_2023, GRAPH_2023),
        )
        for key, result_path, graph_path in cases:
            with self.subTest(case=key):
                self.assertTrue(result_path.exists(), f"thiếu {result_path.name}")
                result = read_json(result_path)
                graph = self.graphs[key]
                claim_ids, evidence_ids = graph_ids(graph)

                self.assertEqual(result["contractVersion"], graph["contractVersion"])
                self.assertEqual(result["contractVersion"], CONTRACT)
                self.assertEqual(result["requestId"], graph["requestId"])
                self.assertTrue(result["requestId"])

                for finding in result["findings"]:
                    self.assertTrue(finding["claimIds"], finding["id"])
                    self.assertTrue(finding["evidenceIds"], finding["id"])
                    for claim_id in finding["claimIds"]:
                        self.assertIn(claim_id, claim_ids, finding["id"])
                    for evidence_id in finding["evidenceIds"]:
                        self.assertIn(evidence_id, evidence_ids, finding["id"])

                # The checked-in output is the current output of the rule engine.
                self.assertEqual(
                    result,
                    self.runs[key],
                    f"{result_path.name} không khớp output hiện tại của run_rules.py",
                )


if __name__ == "__main__":
    unittest.main(verbosity=2)
