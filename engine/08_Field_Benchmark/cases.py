"""Comparison units and questions. Reference decisions are kept out of review exports."""

from claims import CLAIMS, SOURCES

BY_ID = {c['id']: c for c in CLAIMS}
ISSUERS = ('AAHK', 'MTR', 'CLP')
QUESTIONS = {
    'G1': 'Is the same quantity displayed at different unit scales?',
    'G5': 'Is a publication date missing from this supplied report set (package release accepted)?',
    'G6': 'Do the two displayed amounts for the same reference need reconciliation after scale and rounding?',
    'G9': 'Did this environmental figure change across periods beyond displayed rounding (include intensities)?',
    'R1': 'Did the allocation status wording change in substance?',
    'R2': 'Did the 2023 bond allocation to T2 Concourse change?',
    'R3': 'Did estimated avoided emissions change while estimated energy savings stayed flat?',
    'R4': 'Does the latest allocation update in this packet lack a contemporaneous financing split despite an earlier split?',
}


def issuer(key):
    return SOURCES[BY_ID[key]['documentId']]['issuer']


def comparisons():
    for rule, pairs in {
        'G6': ('MA MB MC MD ME MF MG MH MI MK ML MM MN MO MP MQ MR MS MT '
               'ETL02 ETL04 ETL07 ETL09 ETL11 ETL12 ETL13 ETL14 ETL15 ETL16 ETL17 ETL18 '
               'AP1 AP2 AP3 AP4 AP5 AP6 AP7 AP8 AP9'),
        'G1': 'MS MT', 'R1': 'AS', 'R2': 'AT',
        'G9': 'RG RI AE1 AE2 AE3 AE4 AE5 AE6 AE7 AC1 AC2 AC3 AC4 AC5 AC6 AC7',
    }.items():
        for key in pairs.split():
            yield rule + ':' + key, (key + 'a', key + 'b')
    yield 'R3:T2', ('AE1a', 'AE1b', 'AC1a', 'AC1b')
    yield 'R4:split', ('AFa', 'AFb', 'ASb')
    for name in ISSUERS:
        yield 'G5:' + name, tuple(k for k in BY_ID if issuer(k) == name)


CASES = dict(comparisons())
