"""Regression checks for unit conversion, rounding and comparable claim groups."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "06_Graph/minhanh"), str(ROOT / "06_Graph/baohan")]
from generic_rules import rule_g6_period_contradiction, rule_g8_commitment_gap, rule_g9_period_change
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

    def test_missing_evidence_requires_review(self):
        finding, = self.g6([("100", "HKD million"), ("100", "HKD million"), ("150", "HKD million")])
        self.assertEqual((finding["status"], finding["alertDecision"]), ("UNVERIFIED", "NEEDS_REVIEW"))
        self.assertIn("150 HKD million", finding["reason"])

    def source_graph(self):
        g = graph([("90", "HKD million"), ("100", "HKD million"), ("150", "HKD million"),
                   ("200", "HKD million", {"basis": "COMMITMENT"})])
        text = "Allocated proceeds: 100 HKD million\nAllocated proceeds: 150 HKD million"
        nodes, edges = g.nodes, []
        for index, quote in enumerate(text.splitlines(), 1):
            cid, eid = f"C{index}", f"E{index}"
            g.claims[cid].update(documentId="D", text=quote, evidenceIds=[eid])
            nodes.append(dict(id=eid, type="Evidence", documentId="D", page=2, pageText=text, quote=quote))
            edges.append(dict(type="EVIDENCE_FOR", **{"from": eid, "to": cid}))
        return Graph(dict(nodes=nodes, edges=edges))

    def test_real_conflict_including_third_claim(self):
        finding, = rule_g6_period_contradiction(self.source_graph(), "B1", {})
        self.assertEqual((finding["status"], finding["alertDecision"]), ("CONTRADICTED", "YES"))
        self.assertEqual(finding["claimIds"], ["C1", "C2"])
        self.assertEqual(finding["evidenceIds"], ["E1", "E2"])

    def test_uncertain_context_never_escalates(self):
        for target, changes in [
            ("C2", dict(extractionUncertainty={"kind": "SCOPE_AMBIGUOUS"})),
            ("C2", dict(eventDate="2024-11-30")), ("C2", dict(valueRaw="50")),
            ("E2", dict(pageText=None)), ("E2", dict(quote="150 HKD million")),
            ("E2", dict(page=3)), ("E2", dict(documentId="Other")),
            ("both", dict(scope="UNKNOWN")), ("both", dict(basis="UNKNOWN")),
            ("both", dict(scopeDescription="")),
        ]:
            with self.subTest(changes=changes):
                g = self.source_graph()
                del g.claims["C0"]
                del g.claims["C3"]
                if target == "both":
                    for c in g.claims.values():
                        c.update(changes)
                else:
                    (g.claims if target.startswith("C") else g.evidence)[target].update(changes)
                finding, = rule_g6_period_contradiction(g, "B1", {})
                self.assertEqual((finding["status"], finding["alertDecision"]), ("UNVERIFIED", "NEEDS_REVIEW"))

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

    def g9(self, *rows):
        values = []
        for i, (value, unit, *overrides) in enumerate(rows):
            fields = dict(metricName="GHG intensity", eventType="REPORTING_EVIDENCE",
                          reportingPeriod=str(2023 + i), eventDate=f"{2023 + i}-12-31")
            if overrides:
                fields.update(overrides[0])
            values.append((value, unit, fields))
        return rule_g9_period_change(graph(values), "B1", {})

    def test_g9_delta_uses_reported_unit(self):
        for before, after, unit, expected in [
            ("17,500", "17,100", "tCO2e/year", "-400 tCO2e/year (-2.29%)"),
            ("130", "50", "MWh/year", "-80 MWh/year (-61.54%)"),
            ("2.40", "2.64", "million tonnes/year", "+0.24 million tonnes/year (+10.00%)"),
            ("90", "99", "GWh", "+9 GWh (+10.00%)"),
            ("903,722,000", "881,474,236", "kgCO2e", "-22247764 kgCO2e (-2.46%)"),
            ("0.048", "0.045", "kgCO2e/passenger-km", "-0.003 kgCO2e/passenger-km (-6.25%)"),
        ]:
            with self.subTest(unit=unit):
                finding, = self.g9((before, unit), (after, unit))
                self.assertIn(": " + expected, finding["reason"])
                self.assertEqual((finding["status"], finding["alertDecision"]), ("SUPPORTED", "NO"))

    def test_g9_mixed_units_render_both_scales(self):
        for before, after, expected in [
            (("2", "tonnes/year"), ("3,000", "kg/year"), "+1 tonnes/year / +1000 kg/year (+50.00%)"),
            (("1250", "kgCO2e"), ("1.00", "tCO2e"), "-250 kgCO2e / -0.25 tCO2e (-20.00%)"),
            (("1.50", "thousand MWh"), ("1.8", "GWh"), "+0.3 thousand MWh / +0.3 GWh (+20.00%)"),
            (("48", "gCO₂e per passenger-km"), ("0.045", "kgCO2e/pkm"),
             "-3 gCO₂e per passenger-km / -0.003 kgCO2e/pkm (-6.25%)"),
            (("400", "kg CO2/MWh"), ("0.38", "kg CO2/kWh"),
             "-20 kg CO2/MWh / -0.02 kg CO2/kWh (-5.00%)"),
        ]:
            with self.subTest(expected=expected):
                finding, = self.g9(before, after)
                self.assertIn(": " + expected, finding["reason"])

    def test_g9_excludes_rounded_equivalents_and_zero_baselines(self):
        for before, after in [
            (("0", "kg"), ("12", "kg")),
            (("1.2", "tonnes of CO₂e per year"), ("1250", "kgCO2e/year")),
            (("1", "million kWh"), ("1", "GWh")),
            (("0.048", "kgCO2e/passenger-km"), ("48", "gCO2e/passenger km")),
        ]:
            with self.subTest(before=before):
                self.assertEqual(self.g9(before, after), [])

    def test_incompatible_denominators_and_numerators_are_isolated(self):
        for unit in ["kgCO2e", "kgCO2e/year", "kgCO2e/kWh", "kgCO2e/km", "kgCO2/passenger-km",
                     "kgCO2e/million passenger-km", "kWh/passenger-km", "kgCO2e/passenger-km/year"]:
            with self.subTest(unit=unit):
                rows = [("10", "kgCO2e/passenger-km"), ("1", unit)]
                self.assertEqual(self.g9(*rows), [])
                self.assertEqual(self.g6(rows), [])
                self.assertEqual(rule_g8_commitment_gap(graph([(*rows[0], {"basis": "COMMITMENT"}),
                                                               rows[1]]), "B1", {}), [])
        self.assertEqual(self.g9(("1", "HKD"), ("200", "HKD")), [])
        self.assertEqual(self.g9(("1", "kgCO2e"), ("2", "kgCO2e", {"basis": "ESTIMATE"})), [])
        self.assertEqual(self.g9(("1", "kgCO2e"), ("2", "kgCO2e", {"scopeDescription": "other"})), [])

    def test_g9_interleaved_intensity_and_total_series(self):
        findings = self.g9(("100", "kgCO2e"), ("0.048", "kgCO2e/passenger-km"),
                           ("95", "kgCO2e"), ("0.045", "kgCO2e/passenger-km"))
        self.assertCountEqual([f["claimIds"] for f in findings], [["C0", "C2"], ["C1", "C3"]])


if __name__ == "__main__":
    unittest.main()
