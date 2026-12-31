"""Hand-selected transcriptions. Square brackets mark the value, never part of a quote."""

import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCES = json.loads((HERE / 'sources.json').read_text(encoding='utf-8'))
MILLION = 'HKD million'
AA_BOND = 'AAHK 2023 Green Bond'


def observation(key, doc, page, excerpt, metric, unit, scope, subject, *,
                date=None, estimate=False, allocation=False):
    match = re.fullmatch(r'([^\[\]]*)\[([^\[\]]+)\]([^\[\]]*)', excerpt)
    if not match or not unit or str(page) not in SOURCES[doc]['anchors']:
        raise ValueError(key)
    before, value, after = match.groups()
    if unit != 'text' and (not re.fullmatch(r'(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?', value)
                           or re.search(r'[\d.,]$', before) or re.match(r'\d|[.,]\d', after)):
        raise ValueError(f'{key}: incomplete numeric token')
    return dict(id=key, documentId=doc, page=page, quote=before + value + after,
                metricName=metric, valueRaw=value, unit=unit, scope=scope,
                scopeDescription=subject, reportingPeriod=date or SOURCES[doc]['periodEnd'],
                basis='ESTIMATE' if estimate else 'REPORTED_ACTUAL',
                eventType='PROCEEDS_ALLOCATION' if allocation else 'REPORTING_EVIDENCE')


def mtr():
    # Table 2 last column vs Table 3 first numeric column. Keep both transcriptions.
    rows = '''
A Kwun Tong Line Extension Low Carbon Transportation HKD 6,900 million HKD 6,500 million* HKD [5,425] million|A [5,425] 42,120 7.76
B South Island Line (East) Low Carbon Transportation HKD 17,200 million HKD 17,075 million HKD [14,044] million|B [14,044] 33,610 2.39
C Replacement of 1st Generation M-Trains Low Carbon Transportation HKD 7,100 million HKD 2,782 million HKD [1,448] million|C [1,448] 11,240 7.76
D Replacement of Rail Power Line Low Carbon Transportation HKD 4,900 million HKD 1,253 million HKD [200] million|D [200] 1,550 7.76
E Battery Locomotives Acquisition Low Carbon Transportation HKD 265 million HKD 92 million HKD [63] million|E [63] 290 4.55
F Replacement of Chillers at Stations/Depot Facilities (Stage 1 - completed, Stage 2 - new) Energy Efficiency HKD 1,300 million HKD 1,182 million HKD [1,182] million|F [1,182] 16,080 13.61
G Trackside Energy Storage (pilot) Energy Efficiency HKD 21 million HKD 21 million HKD [21] million|G [21] - -
H Smart Intelligent Power Module (R-IPM) Energy Efficiency HKD 98 million HKD 90 million HKD [90] million|H [90] 1,940 21.53
I Regenerative Station Energy Saving Inverter System Energy Efficiency HKD 8 million HKD 7 million HKD [7] million|I [7] 250 35
K Carbon Neutral Station Design Sustainable Transit Station HKD 5 million HKD 5 million HKD [5] million|K [5] - -
L Lok Ma Chau Wetland Biodiversity and conservation HKD 4~5 million per year HKD 37 million (from 2017) HKD [37] million|L [37] - -
M Replacement of Light Rail Vehicles Low Carbon Transportation HKD 1,008 million HKD 1,008 million HKD [989] million|M [989] 7,680 7.76
N Tung Chung Line Extension Low Carbon Transportation HKD 24,195 million HKD 5,098 million HKD [1,500] million|N [1,500] 1,450 0.96
O Tuen Mun South Extension Low Carbon Transportation HKD 18,233 million HKD 2,629 million HKD [1,500] million|O [1,500] 620 0.41
P Kwu Tung Station Low Carbon Transportation HKD 6,556 million HKD 1,235 million HKD [1,000] million|P [1,000] 2,430 2.43
Q Northern Link Main Line (Design Stage) Low Carbon Transportation HKD 4,262 million HKD 1,556 million HKD [565] million|Q [565] 4,390 7.76
R New Trains for Shatin to Central Link Low Carbon Transportation HKD 2,400 million HKD 2,335 million HKD [1,000] million|R [1,000] 7,760 7.76'''
    for line in rows.strip().splitlines():
        for side, page, quote in zip('ab', (4, 6), line.split('|'), strict=True):
            yield observation('M' + line[0] + side, 'M24', page, quote, 'Project allocation',
                              MILLION, 'PROJECT', 'MTR #' + line[0], allocation=True)
    for key, metric, page, unit, first, second in [
        ('MS', 'Outstanding sustainable finance including SLL', 3, 'HKD',
         'The current outstanding sustainable finance at the end of 2024 are HKD[32.1] billion',
         'Total outstanding sustainable finance (including SLL for general corporate working capital) HKD [32,075,744,705]'),
        ('MT', 'Eligible investments allocation', 4, MILLION,
         'allocated HKD[29.1] billion to Eligible Investments projects',
         'Total: HKD 94,488 million HKD 42,905 million HKD [29,076] million')]:
        for side, p, q, u in [('a', 2, first, 'HKD billion'), ('b', page, second, unit)]:
            yield observation(key + side, 'M24', p, q, metric, u, 'PORTFOLIO', metric, allocation=key == 'MT')
    for key, metric, unit, old, new in [
        ('RG', 'Railway operating GHG emissions', 'kgCO2e', '[903,722,000] kgCO2e in 2023',
         'in 2024 was [881,474,236] kgCO2e'),
        ('RI', 'MTR railway emission intensity', 'kgCO2e/passenger-km',
         '[0.048] kgCO2e/passenger-km in 2023', 'The GHG emission MTR rounds to [0.045] kgCO2e/passenger-km')]:
        for side, date, q in [('a', '2023-12-31', old), ('b', '2024-12-31', new)]:
            yield observation(key + side, 'M24', 10, q, metric, unit, 'ISSUER', 'MTR railway', date=date)


def clp():
    # All Castle Peak Power loan references; compare facility columns, never allocated totals.
    rows = '''
14 September 2020 15 [1,795] ETL02|7|ETL02 - 1,514 (100%) 1,514 (100%) - [1,514] (100%)
24 May 2023 2 [296] ETL07|7|ETL07 85 (29%) 124 (42%) 209 (71%) 87 (29%) [296] (100%)
2 June 2023 2 [243] ETL09|7|ETL09 - - - 243 (100%) [243] (100%)
24 June 2024 1 [243] ETL16|7|ETL16 - 243 (100%) 243 (100%) - [243] (100%)
21 June 2024 1 [300] ETL17|7|ETL17 - 300 (100%) 300 (100%) - [300] (100%)
24 June 2024 1 [243] ETL18|7|ETL18 - 243 (100%) 243 (100%) - [243] (100%)
30 June 2021 15 [1,474] ETL04|8|ETL04 - 1,413 (100%) 1,413 (100%) - [1,413] (100%)
26 February 2024 2 [950] ETL12|8|ETL12 950 (100%) - 950 (100%) - [950] (100%)
1 March 2024 1 [402] ETL13|8|ETL13 - - - 402 (100%) [402] (100%)
29 February 2024 2 [920] ETL14|8|ETL14 439 (48%) 481 (52%) 920 (100%) - [920] (100%)
26 February 2024 1 [850] ETL15|8|ETL15 304 (36%) - 304 (36%) 546 (64%) [850] (100%)
19 February 2024 2 [300] ETL11|7|ETL11 - 300 (100%) 300 (100%) - [300] (100%)'''
    for line in rows.strip().splitlines():
        left, page, right = line.split('|')
        ref = left.split()[-1]
        if right.split()[0] != ref:
            raise ValueError(ref)
        for side, p, q in [('a', 6, left), ('b', int(page), right)]:
            yield observation(ref + side, 'C24', p, q, 'Facility amount', MILLION,
                              'PROGRAMME', 'Castle Peak Power Company Limited ' + ref)


def aahk():
    for key, doc, quote, metric, unit in [
        ('AFa', 'A23', 'New financing [51]%', 'New financing', '%'),
        ('AFb', 'A23', 'Refinancing [49]%', 'Refinancing', '%'),
        ('ASa', 'A24', 'This issuance was [fully allocated or earmarked] as of 31 March 2024.', 'Allocation status', 'text'),
        ('ASb', 'A25', 'This issuance was [fully allocated] as of 31 March 2025.', 'Allocation status', 'text')]:
        yield observation(key, doc, 6, quote, metric, unit, 'BOND', AA_BOND, allocation=True)
    for side, doc, amount in [('a', 'A24', '6,051'), ('b', 'A25', '6,177')]:
        yield observation('AT' + side, doc, 10, f'2023 Green Bond: HK$[{amount}] million',
                          'Bond proceeds allocated to T2 Concourse', MILLION, 'PROJECT', 'T2 Concourse', allocation=True)
    # Page 8: rightmost (2023 bond) column vs project-level descriptions.
    for index, (page, row, amount) in enumerate([
        (11, 'AsiaWorld-Expo Phase 2 – [373]', '373'),
        (13, 'Airportcity Link and Airport Tung Chung Link 843 [665]', '665'),
        (14, 'Airport-wide Electric Charging Infrastructure and Electric Fleet 245 [465]', '465'),
        (16, 'Modernisation of Escalators and Walkways in Terminal 1 – [93]', '93'),
        (17, 'Enhancement of Lighting in Terminal 1 – [34]', '34'),
        (17, 'Replacement of Sewage and Stormwater Pumping Systems – [26]', '26'),
        (17, 'Solar Irradiance Predictive Control for Air Handling Units at Terminal 1 – [2]', '2'),
        (19, 'Solar Panel Array on Expanded Terminal 2 – [12]', '12'),
        (21, 'Marine Ecology Enhancement Projects – [3]', '3')], 1):
        subject = row.rsplit(' ', 2)[0]
        for side, p, q in [('a', 8, row), ('b', page, f'2023 Green Bond: HK$[{amount}] million')]:
            yield observation(f'AP{index}{side}', 'A25', p, q, 'Project allocation', MILLION,
                              'PROJECT', subject, allocation=True)
    # Project estimates as published each year. The metric qualifier keeps G9 series separate.
    for index, (project, page, old, new, previous, latest) in enumerate([
        ('T2 Concourse', 10, '45,000', '45,000', '17,500', '17,100'),
        ('T2 Concourse PV', 10, '690', '690', '269', '262'),
        ('AsiaWorld-Expo Phase 2', 11, '5,267', '5,267', '2,054', '2,001'),
        ('T1 escalators and walkways', 16, '180', '180', '70', '68'),
        ('T1 lighting', 17, '1,000', '1,000', '390', '380'),
        ('Sewage and stormwater pumps', 17, '130', '50', '50', '19'),
        ('Expanded Terminal 2 solar array', 19, '317', '317', '124', '120')], 1):
        energy = 'Estimated annual energy savings' if index != 2 else 'Estimated annual renewable energy generation'
        emissions = 'Estimated annual avoided emissions'
        if index != 1:
            energy += ': ' + project
            emissions += ': ' + project
        for side, doc, mwh, co2 in [('a', 'A24', old, previous), ('b', 'A25', new, latest)]:
            q = f'[{mwh}] MWh of electricity saved per year'
            if index in (1, 3):
                q = f'[{mwh}] MWh total annual energy savings'
            if index == 2:
                q = f'approximately [{mwh}] MWh of renewable energy per year'
            tail = 'reduced per year' if index == 3 else 'avoided annually'
            yield observation(f'AE{index}{side}', doc, page, q, energy, 'MWh/year', 'PROJECT', project, estimate=True)
            prefix = '' if index == 2 else '• '
            yield observation(f'AC{index}{side}', doc, page, f'{prefix}[{co2}] tonnes of CO2e {tail}',
                              emissions, 'tCO2e/year', 'PROJECT', project, estimate=True)


CLAIMS = [*mtr(), *clp(), *aahk()]
