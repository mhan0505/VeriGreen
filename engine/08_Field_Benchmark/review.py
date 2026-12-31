"""Coordinator utility for a future study. Generates empty forms outside the repository."""

import argparse
import csv
import json
import math
import random
import statistics
from collections import defaultdict
from pathlib import Path

from cases import BY_ID, CASES, ISSUERS, QUESTIONS
from claims import HERE, SOURCES

LABELS = ('yes', 'no', 'uncertain')
ITEMS = {f'Q{i:03}': key for i, key in enumerate(sorted(CASES), 1)}
FIELDS = ['item', 'question', 'evidence_refs', 'label', 'rationale_and_page']


def write(path, fields, rows=()):
    with path.open('x', encoding='utf-8-sig', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def read(path):
    with path.open(encoding='utf-8-sig', newline='') as stream:
        return list(csv.DictReader(stream))


def question(item):
    key = ITEMS[item]
    rule = key.split(':')[0]
    ids = CASES[key]
    refs = sorted({BY_ID[k]['documentId'] for k in ids}) if rule == 'G5' else ids
    return dict(item=item, question=QUESTIONS[rule], evidence_refs=' '.join(refs))


def prepare(folder):
    folder.mkdir(parents=True, exist_ok=False)
    for seed, filename in enumerate(('A.csv', 'B.csv')):
        rows = [question(i) for i in ITEMS]
        random.Random(seed).shuffle(rows)
        write(folder / filename, FIELDS, rows)
    write(folder / 'observations.csv', list(next(iter(BY_ID.values()))), BY_ID.values())
    write(folder / 'sources.csv', ['documentId', *next(iter(SOURCES.values()))],
          [dict(v, documentId=k, anchors=json.dumps(v['anchors'])) for k, v in SOURCES.items()])
    write(folder / 'work.csv', ['packet', 'operator_code', 'arm', 'order', 'active_seconds',
                                'elapsed_seconds', 'loaded_hkd_hour', 'external_hkd', 'correct', 'total'])
    write(folder / 'interviews.csv', ['session_code', 'consent', 'role_band', 'frequency',
          'current_process', 'pain_point', 'evidence_needed', 'pilot_decision', 'price_response', 'objection'])


def labels(path, expected):
    result = {}
    for row in read(path):
        item = row['item']
        if (item in result or item not in expected or row['label'] not in LABELS
                or not row['rationale_and_page'].strip() or any(row[k] != v for k, v in question(item).items())):
            raise ValueError(f'{path.name}: invalid or duplicate response {item}')
        result[item] = row['label']
    if result.keys() != set(expected):
        raise ValueError(f'{path.name}: incomplete response set')
    return result


def review(folder, score=False):
    a, b = (labels(folder / name, ITEMS) for name in ('A.csv', 'B.csv'))
    disputed = [i for i in ITEMS if a[i] != b[i] or a[i] == 'uncertain']
    observed = sum(a[i] == b[i] for i in ITEMS) / len(ITEMS)
    chance = sum(list(a.values()).count(l) * list(b.values()).count(l) for l in LABELS) / len(ITEMS)**2
    out = dict(rawAgreement=observed, kappa=(observed - chance) / (1 - chance) if chance < 1 else None,
               needsAdjudication=len(disputed))
    decision_file = folder / 'adjudication.csv'
    if not score:
        write(decision_file, FIELDS, map(question, disputed))
        return out
    final = a | labels(decision_file, disputed)
    # Only after labels have been locked do we open engine output.
    from benchmark import ENGINE_VERSION, predictions, request, run, scores
    predicted = predictions([run(request(name, {})) for name in ISSUERS])
    eligible = {ITEMS[i] for i in ITEMS if final[i] != 'uncertain'}
    positives = {ITEMS[i] for i in ITEMS if final[i] == 'yes'}
    out.update(engine=ENGINE_VERSION, excluded=len(ITEMS) - len(eligible), scored=len(eligible),
               unmapped=sorted(predicted.keys() - CASES.keys()),
               agreementWithAdjudicated=scores(positives, predicted.keys() & eligible, eligible))
    return out


def costs(folder):
    packets = defaultdict(dict)
    for row in read(folder / 'work.csv'):
        packet, arm = row['packet'], row['arm']
        active, elapsed, wage, fees = (float(row[k]) for k in
            ('active_seconds', 'elapsed_seconds', 'loaded_hkd_hour', 'external_hkd'))
        correct, total = int(row['correct']), int(row['total'])
        if (not packet or not row['operator_code'] or arm not in ('manual', 'assisted') or arm in packets[packet]
                or not all(math.isfinite(x) for x in (active, elapsed, wage, fees))
                or not (0 < active <= elapsed and wage >= 0 and fees >= 0 and 0 <= correct <= total and total > 0)):
            raise ValueError('invalid timing/cost row or duplicate arm')
        packets[packet][arm] = (row['operator_code'], total, active, elapsed, wage * active / 3600 + fees, correct / total)
    if not packets:
        raise ValueError('no work measured')
    differences = []
    for arms in packets.values():
        if len(arms) != 2 or arms['manual'][0] == arms['assisted'][0] or arms['manual'][1] != arms['assisted'][1]:
            raise ValueError('need both arms with distinct operators and identical question counts')
        differences.append([a - b for a, b in zip(arms['manual'][2:], arms['assisted'][2:])])
    return dict(pairedPackets=len(packets), medianManualMinusAssisted=dict(zip(
        ('activeSeconds', 'elapsedSeconds', 'costHKD', 'correctFraction'), map(statistics.median, zip(*differences)))))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['prepare', 'agreement', 'score', 'costs'])
    parser.add_argument('folder', type=Path)
    args = parser.parse_args()
    if args.folder.resolve().is_relative_to(HERE.parents[1]):
        parser.error('use a private folder outside the repo')
    if args.action == 'prepare':
        prepare(args.folder)
    else:
        result = costs(args.folder) if args.action == 'costs' else review(args.folder, args.action == 'score')
        print(json.dumps(result, indent=2))
