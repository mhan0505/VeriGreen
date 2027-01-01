"""Regression tests, including simulated form I/O. No human data or PDFs needed."""

import csv
import tempfile
import unittest
from pathlib import Path

import benchmark as bench
import review
from engine_core import health_payload


class EngineTests(unittest.TestCase):
    def test_offline(self):
        result = bench.benchmark({}, 2)
        self.assertEqual(result['observations'], {'MTR': 42, 'CLP': 24, 'AAHK': 52})
        self.assertEqual(result['comparisons'], 65)
        self.assertEqual(result['quotesUnchecked'], 118)
        self.assertEqual(result['quotesChecked'], 0)
        self.assertEqual(result['unexpected'], [])
        self.assertEqual(result['missed'], [])
        self.assertTrue(all(result['designedControls'].values()))
        self.assertTrue(all(v['percentOK'] for v in result['g9Reasons'].values()))
        self.assertEqual(len(result['g9Reasons']), 10)
        self.assertTrue(all(v['deltaOK'] for v in result['g9Reasons'].values()))
        self.assertEqual(result['g9Reasons']['G9:RI']['displayedDelta'], '-0.003 kgCO2e/passenger-km')
        self.assertEqual(result['g9Reasons']['G9:AC1']['expectedDelta'], '-400 tCO2e/year')
        self.assertEqual(result['genericRulesSha256'], health_payload()['genericRulesSha256'])
        self.assertEqual(result['decisionCounts'], {'NO': 13, 'NEEDS_REVIEW': 7})
        self.assertEqual(result['g6Statuses'], {'G6:ETL02': 'UNVERIFIED', 'G6:ETL04': 'UNVERIFIED'})
        for key, decision in result['decisions'].items():
            expected = {'G1': 'NEEDS_REVIEW', 'G5': 'NEEDS_REVIEW', 'R4': 'NEEDS_REVIEW', 'G6': 'NEEDS_REVIEW'}
            self.assertEqual(decision, expected.get(key.split(':')[0], 'NO'))

    def test_reference_and_scoring(self):
        self.assertEqual(len(bench.POSITIVE), 20)
        self.assertEqual(bench.scores({'a', 'b'}, {'a', 'c'}, 'abcd'),
                         dict(tp=1, fp=1, fn=1, tn=1, precision=.5, recall=.5, falsePositiveRate=.5))
        self.assertIsNone(bench.scores([], [], [])['recall'])
        self.assertEqual(len({(c['documentId'], c['page'], c['quote']) for c in bench.CLAIMS}), 118)


def replace_rows(path, rows):
    with path.open('w', encoding='utf-8', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)


class ReviewTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name) / 'forms'
        review.prepare(self.folder)

    def test_blind_then_adjudicate(self):
        with self.assertRaises(ValueError):
            review.review(self.folder)
        for filename in ('A.csv', 'B.csv'):
            path = self.folder / filename
            rows = review.read(path)
            self.assertEqual(len(rows), 65)
            for row in rows:
                self.assertEqual(row['label'], '')
                self.assertNotIn('G6:', str(row))
                row.update(label='no', rationale_and_page='test only')
                if filename == 'B.csv' and row['item'] == 'Q001':
                    row['label'] = 'yes'
            replace_rows(path, rows)
        self.assertEqual(review.review(self.folder)['needsAdjudication'], 1)
        path = self.folder / 'adjudication.csv'
        with self.assertRaises(ValueError):
            review.review(self.folder, True)
        replace_rows(path, [dict(review.read(path)[0], label='uncertain', rationale_and_page='test only')])
        self.assertEqual(review.review(self.folder, True)['scored'], 64)

    def test_cost_pairing(self):
        path = self.folder / 'work.csv'
        row = dict(packet='test', operator_code='one', arm='manual', order=1, active_seconds=60,
                   elapsed_seconds=80, loaded_hkd_hour=120, external_hkd=0, correct=1, total=2)
        replace_rows(path, [row])
        with self.assertRaises(ValueError):
            review.costs(self.folder)
        replace_rows(path, [row, dict(row, operator_code='two', arm='assisted', active_seconds=30, external_hkd=.5)])
        self.assertEqual(review.costs(self.folder)['medianManualMinusAssisted']['costHKD'], .5)


if __name__ == '__main__':
    unittest.main()
