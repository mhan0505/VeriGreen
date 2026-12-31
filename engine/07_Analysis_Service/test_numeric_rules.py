"""Regression checks for unit conversion, rounding and comparable claim groups."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "06_Graph/minhanh"), str(ROOT / "06_Graph/baohan")]
from generic_rules import rule_g6_period_contradiction, rule_g8_commitment_gap
from run_rules import Graph


def graph(values):
    claims = []
    for index, value in enumerate(values):
        claim = dict(id=f"C{index}", type="Claim", bondId="B1", metricName="Allocated proceeds",
                     scope="PORTFOLIO", scopeDescription="Eligible investments", eventType="PROCEEDS_ALLOCATION",
                     reportingPeriod="2024", basis="REPORTED_ACTUAL", eventDate="2024-12-31",
                     evidenceIds=[], valueRaw=value[0], unit=value[1])
        if len(value) > 2:
            claim.update(value[2])
        claims.append(claim)
    return Graph(dict(nodes=claims, edges=[]))


class NumericRules(unittest.TestCase):
    def g6(self, values):
        return rule_g6_period_contradiction(graph(values), "B1", {})

    def test_equivalent_and_rounding(self):
        for values in [
            [("29.1", "HKD billion"), ("29,075,744,705", "HKD")],
            [("1,000", "HK$ million"), ("1,000,000", "HKD thousand")],
            [("29.1", "HKD billion"), ("29.08", "HKD billion")],
            [("1,000.00", "HKD"), ("1000", "HKD")],
            [("1", "tCO2e"), ("1000", "kgCO2e")],
            [("1", "GWh"), ("1000", "MWh")],
        ]:
            with self.subTest(values=values):
                self.assertEqual(self.g6(values), [])

    def test_incomparable_or_invalid_values_do_not_raise_yes(self):
        for value, unit in [("100", "USD million"), ("NaN", "HKD million"),
                            ("Infinity", "HKD million"), ("100", ""),
                            ("different", "HKD million"), ("20", "unknown")]:
            self.assertEqual(self.g6([("100", "HKD million"), (value, unit)]), [])

    def test_real_conflict_including_third_claim(self):
        findings = self.g6([("100", "HKD million"), ("100", "HKD million"), ("150", "HKD million")])
        self.assertEqual(len(findings), 1)
        self.assertEqual(findings[0]["alertDecision"], "YES")
        self.assertIn("150 HKD million", findings[0]["reason"])

    def test_mixed_basis_does_not_hide_actual_conflict(self):
        self.assertEqual(len(self.g6([("100", "HKD million"), ("150", "HKD million"),
                                     ("200", "HKD million", {"basis": "COMMITMENT"})])), 1)

    def test_distinct_projects_are_not_contradictions(self):
        self.assertEqual(self.g6([("100", "HKD million"),
                                 ("150", "HKD million", {"scopeDescription": "Another portfolio"})]), [])

    def test_g8_converts_units_and_checks_all_pairs(self):
        target = ("1", "HKD billion", {"basis": "COMMITMENT"})
        for value in ["1000", "1001"]:
            self.assertEqual(rule_g8_commitment_gap(graph([target, (value, "HKD million")]), "B1", {}), [])
        findings = rule_g8_commitment_gap(graph([target, ("1000", "HKD million"), ("499", "HKD million")]), "B1", {})
        self.assertEqual(len(findings), 1)
        self.assertEqual(findings[0]["alertDecision"], "NEEDS_REVIEW")


if __name__ == "__main__":
    unittest.main()
