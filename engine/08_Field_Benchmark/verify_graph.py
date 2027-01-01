#!/usr/bin/env python3
"""Check two public, non-replay cases and all three pinned DEV responses.

From the benchmark folder: python -B -S verify_graph.py [https://graph-origin]
Python 3.10+, stdlib only. No PDF, credentials, private workspace or model calls.
"""

import argparse
import hashlib
import json
import sys
import uuid
from pathlib import Path
from urllib.request import Request, urlopen

ENGINE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ENGINE / '08_Field_Benchmark'))
import benchmark as bench


def http(url, payload=None, *, raw=False):
    data = None if payload is None else json.dumps(payload).encode('utf-8')
    headers = {'Cache-Control': 'no-cache', 'Accept': 'application/json'}
    if data is not None:
        headers['Content-Type'] = 'application/json'
    with urlopen(Request(url, data=data, headers=headers), timeout=60) as response:
        return response.read() if raw else json.load(response)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('origin', nargs='?', default='https://verigreen-analysis.vercel.app')
    origin = parser.parse_args().origin.rstrip('/')
    rules = ENGINE / '07_Analysis_Service' / 'generic_rules.py'
    digest = hashlib.sha256(rules.read_bytes()).hexdigest()
    report = {'origin': origin, 'expectedSha256': digest}
    errors = []

    def check(condition, message):
        if not condition:
            errors.append(message)

    domain = [f'R{i}' for i in range(1, 5)]
    generic = [f'G{i}' for i in range(1, 10)]
    try:
        health = http(origin + '/health')
        report['health'] = health
        for key, expected in {'status': 'ok', 'engine': 'verigreen-graph', 'version': '1.2.2',
                              'contract': 'sentinel-analysis-v1', 'graphSchema': 'sentinel-graph-v1',
                              'domainRules': domain, 'genericRules': generic, 'genericRulesSha256': digest}.items():
            check(health.get(key) == expected, f'/health: missing or different {key}')
    except (OSError, ValueError, AttributeError) as exc:
        errors.append(f'/health: {exc}')

    for name in ('AAHK', 'CLP'):
        request = bench.request(name, {})
        request['requestId'] = 'audit2-' + name + '-' + uuid.uuid4().hex
        try:
            response = http(origin + '/analyze', request)
            engine = response['engine']
            check(response['requestId'] == request['requestId'], name + ': request ID mismatch')
            check(response['contractVersion'] == request['contractVersion'], name + ': contract mismatch')
            check(engine['genericApplied'] is True and engine['genericRules'] == generic
                  and engine['domainRules'] == domain and engine['version'] == '1.2.2', name + ': engine mismatch')
            found = bench.predictions([response])  # Match rule + claim set and validate evidence IDs.
            wanted = {'G9:AC1'} if name == 'AAHK' else {'G6:ETL02', 'G6:ETL04'}
            report[name] = {'requestId': response['requestId'], 'genericApplied': engine['genericApplied'],
                            'observations': len(request['workspace']['claims']),
                            'findings': {k: found[k] for k in sorted(wanted & found.keys())}}
            if name == 'AAHK':
                t2 = found['G9:AC1']
                numbers = bench.reason_checks({'G9:AC1': t2})['G9:AC1']
                report[name]['T2'] = numbers
                check(numbers['displayedDelta'] == '-400 tCO2e/year' and numbers['deltaOK']
                      and numbers['percent'] == '-2.29%' and numbers['percentOK'], 'T2: wrong delta or percentage')
                check((t2['status'], t2['alertDecision']) == ('SUPPORTED', 'NO'), 'T2: wrong decision')
            else:
                check({k for k, f in found.items() if f['rule'] == 'G6'} == wanted, 'CLP: wrong G6 pairs')
                check(all(f['alertDecision'] != 'YES' for f in found.values()), 'CLP: unexpected YES')
                for key in sorted(wanted):
                    f = found[key]
                    check((f['status'], f['alertDecision']) == ('UNVERIFIED', 'NEEDS_REVIEW'), key + ': wrong verdict')
                    for cid in bench.CASES[key]:
                        row = bench.BY_ID[cid]
                        check(row['valueRaw'] + ' ' + row['unit'] in f['reason'], cid + ': wrong amount or unit')
        except (OSError, ValueError, KeyError, IndexError, TypeError, AttributeError) as exc:
            errors.append(f'{name} /analyze: {exc}')

    # The hosted ASGI adapter uses stdlib defaults. FastAPI uses compact UTF-8.
    # Pin the pre-change compact representation and check hosted bytes separately.
    report['replays'] = {}
    for suffix, expected in {
        '': 'e9b460737c91e81291013f3a9e7b5f7ffabb8a8fd2da796abc131653580fb25b',
        '_2023-01-15': '9179cb318bee3c36ee42a5c7e6b39b67e34dae95db6014c4234b49b5d97cd92a',
        '_2024-09-01': '6330b324b59866edb3b1acb0bcb2bc30ce59ce111d2dc3f3e9f36cbc9cdaebd5',
    }.items():
        try:
            req = json.loads((ENGINE / '05_Product_Bridge' / f'analysis_request_dev{suffix}.json').read_bytes())
            status, local = bench.analyze_payload(req)
            key = req['requestId']
            compact = json.dumps(local, ensure_ascii=False, separators=(',', ':')).encode()
            check(status == 200 and hashlib.sha256(compact).hexdigest() == expected, key + ': baseline changed')
            served = http(origin + '/analyze', req, raw=True)
            check(served == json.dumps(local).encode(), key + ': hosted serialization changed')
            report['replays'][key] = {'findings': len(local['findings']), 'hostedSha256': hashlib.sha256(served).hexdigest(),
                                      'compactSha256': hashlib.sha256(compact).hexdigest()}
        except (OSError, ValueError, KeyError, TypeError) as exc:
            errors.append(f'replay{suffix}: {exc}')

    print(json.dumps(dict(report, passed=not errors, errors=errors), indent=2))
    return int(bool(errors))


if __name__ == '__main__':
    sys.exit(main())
