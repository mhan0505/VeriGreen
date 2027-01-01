"""Offline, full graph pipeline. No network, PDF writes or inference calls."""

import argparse
import copy
import hashlib
import json
import math
import platform
import re
import statistics
import sys
import time
import unicodedata
from collections import Counter
from decimal import Decimal
from pathlib import Path

from cases import BY_ID, CASES, ISSUERS, QUESTIONS, issuer
from claims import AA_BOND, CLAIMS, HERE, SOURCES

sys.path.insert(0, str(HERE.parent / '07_Analysis_Service'))
from engine_core import ENGINE_VERSION, analyze_payload

# Author judgements, explicitly independent of engine output at runtime. All other cases: absent.
POSITIVE = set('''G1:MS G1:MT G5:MTR G5:CLP G6:ETL02 G6:ETL04
    G9:RG G9:RI G9:AE6 G9:AC1 G9:AC2 G9:AC3 G9:AC4 G9:AC5 G9:AC6 G9:AC7
    R1:AS R2:AT R3:T2 R4:split'''.split())


def require(ok, message):
    if not ok:
        raise ValueError(message)


def normalized(text):
    return ' '.join(unicodedata.normalize('NFKC', text).split())


def verify_pdfs(roots):
    import fitz  # Optional PyMuPDF, used only on request.

    files = [p for root in roots for p in root.rglob('*') if p.suffix.lower() == '.pdf']
    pages = {}
    for doc, src in SOURCES.items():
        names = {src['sourceUrl'].split('/')[-1], doc + '.pdf'}
        candidates = [p for p in files if p.name in names or
                      (doc.startswith('A') and p.name.endswith(f"_AAHK_Report_20{int(doc[1:])-1}_{doc[1:]}.pdf"))]
        path = next((p for p in candidates if hashlib.sha256(p.read_bytes()).hexdigest() == src['sha256']), None)
        require(path, f'{doc}: missing or different SHA-256; supply {doc}.pdf matching sources.json')
        with fitz.open(path) as pdf:
            for page, anchor in src['anchors'].items():
                text = pdf[int(page) - 1].get_text()
                require(normalized(anchor) in normalized(text), f'{doc}:{page}: missing context')
                pages[doc, int(page)] = text
    for c in CLAIMS:
        text = normalized(pages[c['documentId'], c['page']])
        quote = normalized(c['quote'])
        # Prevent a leading number matching the tail of a larger amount, e.g. 50 vs 1,050.
        pattern = (r'(?<![\d,.])' if quote[0].isdigit() else '') + re.escape(quote)
        if quote[-1].isdigit():
            pattern += r'(?!\d|[,.]\d)'
        require(len(re.findall(pattern, text)) == 1, f"{c['id']}: missing or ambiguous quote")
    return pages


def request(name, pages):
    docs, claims, evidence = [], [], []
    group = 'group-' + name  # Routing only: no ISIN or assumption of a single instrument.
    for doc, src in SOURCES.items():
        if src['issuer'] == name:
            docs.append(dict(id=doc, type='COMBINED_REPORT', issuerId=name, reportingPeriod=src['periodEnd'],
                             pages=[dict(number=p, text=t) for (d, p), t in pages.items() if d == doc],
                             **{k: src[k] for k in ('title', 'publisher', 'publicationDate', 'sourceUrl', 'sha256')}))
    for key, c in BY_ID.items():
        if issuer(key) != name:
            continue
        row = c.copy()
        ev = 'ev-' + key
        evidence.append(dict(id=ev, documentId=row['documentId'], page=row.pop('page'), quote=row.pop('quote')))
        claims.append(dict(**row, issuerId=name, bondId=group, eventDate=c['reportingPeriod'],
                           text=c['quote'], evidenceIds=[ev]))
    ws = dict(issuers=[dict(id=name, legalName=docs[0]['publisher'])],
              bonds=[dict(id=group, issuerId=name, isin=None, identityStatus='NEEDS_REVIEW',
                          name=AA_BOND if name == 'AAHK' else name + ' reporting group')],
              documents=docs, documentBondLinks=[], claims=claims, evidence=evidence)
    return dict(contractVersion='sentinel-analysis-v1', requestId='field-' + name,
                mode='DOCUMENT_REVIEW', asOfDate='2026-12-31', workspace=ws)


def run(req):
    status, result = analyze_payload(req)
    require(status == 200 and result['engine']['genericApplied'], result)
    return result


def predictions(results):
    lookup = {(key.split(':')[0], frozenset(ids)): key for key, ids in CASES.items()}
    require(len(lookup) == len(CASES), 'duplicate case signature')
    found = {}
    for result in results:
        for f in result['findings']:
            # Domain results encode the rule only in the finding ID.
            rule, ids = f['id'].split('-')[1], frozenset(f['claimIds'])
            key = lookup.get((rule, ids), 'unmapped:' + f['id'])
            require(key not in found, 'duplicate finding ' + key)
            require(set(f['evidenceIds']) == {'ev-' + i for i in ids}, 'bad links ' + key)
            found[key] = dict(f, rule=rule)
    return found


def scores(reference, predicted, universe):
    ref, pred, all_keys = set(reference), set(predicted), set(universe)
    tp, fp, fn = len(pred & ref), len(pred - ref), len(ref - pred)
    tn = len(all_keys - pred - ref)
    def ratio(a, b):
        return round(a / b, 4) if b else None
    return dict(tp=tp, fp=fp, fn=fn, tn=tn, precision=ratio(tp, tp + fp),
                recall=ratio(tp, tp + fn), falsePositiveRate=ratio(fp, fp + tn))


def reason_checks(found):
    # Independent arithmetic in printed units; these same-unit pairs need no conversion.
    checks = {}
    for key, f in found.items():
        if key not in CASES or f['rule'] != 'G9':
            continue
        a, b = (BY_ID[i] for i in CASES[key])
        require(a['unit'] == b['unit'], key)
        start, end = (Decimal(x['valueRaw'].replace(',', '')) for x in (a, b))
        delta = end - start
        expected = f"{delta:+f} {a['unit']}"
        pct = f'{delta / start * 100:+.2f}%'
        shown = re.search(r': ([+-][\d.,]+ [^()]+) \(([+-][\d.]+%)\)', f['reason'])
        checks[key] = dict(expectedDelta=expected, displayedDelta=shown[1] if shown else None,
                           percent=pct, deltaOK=bool(shown and shown[1] == expected),
                           percentOK=bool(shown and shown[2] == pct))
    return checks


def controls(req):
    # Deliberately damaged copies. Never treated as observations or scored with them.
    out = {}
    for rule in ('G4', 'G6', 'G7'):
        altered = copy.deepcopy(req)
        ws = altered['workspace']
        c = next(c for c in ws['claims'] if c['id'] == 'MAa')
        if rule == 'G4':
            c['evidenceIds'] = []
        elif rule == 'G6':
            c['valueRaw'] = str(int(c['valueRaw'].replace(',', '')) + 10)
        else:
            # In excerpt mode only, provide a known authentic comparison text for this probe.
            doc = ws['documents'][0]
            if not doc['pages']:
                doc['pages'] = [dict(number=4, text='\n'.join(e['quote'] for e in ws['evidence'] if e['page'] == 4))]
            next(e for e in ws['evidence'] if e['id'] == 'ev-MAa')['quote'] += ' [CONTROL]'
        expected = {'MAa', 'MAb'} if rule == 'G6' else {'MAa'}
        out[rule] = any(f.get('rule') == rule and set(f['claimIds']) == expected for f in run(altered)['findings'])
    return out


def benchmark(pages, repeat):
    require(len(BY_ID) == len(CLAIMS) and POSITIVE <= CASES.keys(), 'bad IDs')
    require(set(BY_ID) == {i for k, ids in CASES.items() if not k.startswith('G5:') for i in ids}, 'coverage')
    requests = {name: request(name, pages) for name in ISSUERS}
    results = [run(r) for r in requests.values()]  # warm-up and reference run
    timings = []
    for _ in range(repeat):
        start = time.perf_counter_ns()
        current = [run(r) for r in requests.values()]
        timings.append((time.perf_counter_ns() - start) / 1e6)
        require(current == results, 'non-deterministic output')
    engines = [r['engine'] for r in results]
    checked = sum(e['quotesChecked'] for e in engines)
    require(checked == (len(CLAIMS) if pages else 0) and not any(e['quotesMismatched'] for e in engines), 'G7')
    found = predictions(results)
    per_rule = {}
    for rule in QUESTIONS:
        keys = {key for key in CASES if key.startswith(rule + ':')}
        per_rule[rule] = scores(keys & POSITIVE, keys & found.keys(), keys)
    source = (HERE.parent / '07_Analysis_Service/generic_rules.py').read_bytes()
    return dict(engine=ENGINE_VERSION, genericRulesSha256=hashlib.sha256(source).hexdigest(),
                python=platform.python_version(), os=platform.system(),
                observations=dict(Counter(issuer(i) for i in BY_ID)), comparisons=len(CASES),
                pdfsVerified=len({d for d, _ in pages}), pagesVerified=len(pages), quotesChecked=checked,
                quotesMismatched=sum(e['quotesMismatched'] for e in engines),
                quotesUnchecked=sum(e['quotesUnchecked'] for e in engines),
                selfAuthored=scores(POSITIVE, found, CASES), byRule=per_rule,
                missed=sorted(POSITIVE - found.keys()), unexpected=sorted(found.keys() - POSITIVE),
                decisions={k: f['alertDecision'] for k, f in sorted(found.items())},
                decisionCounts=dict(Counter(f['alertDecision'] for f in found.values())),
                g6Statuses={k: f['status'] for k, f in sorted(found.items()) if f['rule'] == 'G6'},
                g9Reasons=reason_checks(found), designedControls=controls(requests['MTR']),
                threeRequestsMs=dict(repeats=repeat, median=round(statistics.median(timings), 3),
                                     p95=round(sorted(timings)[math.ceil(.95 * repeat) - 1], 3)))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pdf-root', type=Path, action='append', help='local PDF directory; repeatable, all five required')
    parser.add_argument('--repeat', type=int, default=30)
    parser.add_argument('--strict', action='store_true', help='fail on any reference disagreement or G9 reason error')
    args = parser.parse_args()
    require(args.repeat > 0, 'repeat must be positive')
    report = benchmark(verify_pdfs(args.pdf_root) if args.pdf_root else {}, args.repeat)
    print(json.dumps(report, indent=2))
    require(all(report['designedControls'].values()), 'control failure')
    if args.strict:
        bad = any(not (v['deltaOK'] and v['percentOK']) for v in report['g9Reasons'].values())
        sys.exit(int(bool(report['missed'] or report['unexpected'] or bad)))
