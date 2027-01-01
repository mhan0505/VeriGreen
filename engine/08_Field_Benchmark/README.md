# Hong Kong disclosure benchmark · development sample

**Self-authored expectations. No independent labels or field results.** This tests which findings the local graph engine emits from curated inputs. The numeric correction was developed against these same cases. Treat the rerun as a regression check on a known sample.

**Revision:** The original build and the 1 January 2027 corrections report `1.2.2` for compatibility. The original missed one intensity change and displayed 8 of 9 G9 absolute changes incorrectly. The current build matches **10/10 absolute changes and 10/10 percentages**. G6 now sends both cross-table differences to review. The CLI and `/health` report `genericRulesSha256` over the exact file bytes: `13f34f7d1aa81cc4c33ab308fe154609ce467472b8d70b4fb6b7efcf2f720905` (UTF-8, LF). See the [service revision notes](../07_Analysis_Service/README.md). Observations, cases, source manifest and reference decisions stayed fixed.

## Reproduce

From this directory, Python 3.10+; no network, model, API server or third-party dependencies for the first two commands:

```sh
python -B -S test_benchmark.py -v
python -B -S benchmark.py --strict
# Optional: PyMuPDF (tested with 1.26.4) and local originals
python -B benchmark.py --strict --pdf-root ../../public/pilot --pdf-root /path/to/local/reports
```

`benchmark.py` prints JSON to stdout. `--strict` exits 1 for a missed or unexpected finding or incorrect G9 numeric text. `--repeat N` controls timing.

The default run supplies transcriptions and **no page text**: 118 unchecked quotes. For PDF mode, supply all five documents using the source URL basenames, pilot filenames or `M24.pdf`, `C24.pdf`, `A23.pdf`, `A24.pdf`, `A25.pdf` under the specified directories. The script rejects missing or changed files. [sources.json](sources.json) lists public URLs recorded in the source inventory, local SHA-256 hashes and page context. URL availability was not retested. No PDFs are included here.

## Local run · 2027-01-01 · verigreen-graph 1.2.2

| Reporting group | Reports | Quoted observations | Comparisons | Findings emitted / expected |
|---|---|---:|---:|---:|
| Airport Authority Hong Kong | FY2022/23–2024/25 | 52 | 28 | 12 / 12 |
| MTR Corporation | 2024, including 2023 comparatives | 42 | 24 | 5 / 5 |
| CLP Holdings | 2024, including Castle Peak Power facilities | 24 | 13 | 3 / 3 |
| Total | 5 | 118 | 65 | 20 / 20 |

Both modes returned identical findings. The PDF run verified 5 hashes and 26 context anchors (25 quoted pages plus CLP p.5 for the portfolio date). All 118 transcriptions (112 distinct strings) matched uniquely on their specified 1-based PDF pages after NFKC and whitespace normalization, with numeric boundary checks. Engine G7 checked 118, mismatched 0, unchecked 0. Table layout was also inspected on MTR pp.4,6, CLP pp.6–8 and AAHK 2024/25 p.8. String matching alone cannot establish a value's meaning.

| Finding presence | TP | FP | FN | TN |
|---|---:|---:|---:|---:|
| G1 scale difference | 2 | 0 | 0 | 0 |
| G5 date missing in supplied metadata | 2 | 0 | 0 | 1 |
| G6 amounts requiring reconciliation | 2 | 0 | 0 | 38 |
| G9 environmental change | 10 | 0 | 0 | 6 |
| R1–R4 status, allocation, estimates, financing split | 4 | 0 | 0 | 0 |
| **Total** | **20** | **0** | **0** | **45** |

**Precision 20/20; recall 20/20; false-positive rate 0/45** against the author's selected comparisons. A positive means a finding with that rule and exact set of claim IDs, including informational findings. The engine produced **13 `NO`, 7 `NEEDS_REVIEW` and 0 `YES`**. Previously, 5 went to review and 2 were `YES`. The CLI reports `decisionCounts` and `g6Statuses` separately from detection scores. Those scores exclude explanation correctness and the merits of escalation. These related observations reuse projects and tables; the benchmark does not estimate population accuracy, extraction quality, compliance or time saved.

- **MTR:** 17 project allocations match across Tables 2 and 3. Two rounded portfolio amounts change display scale without contradicting the more precise values. Railway GHG changed by −22,247,764 kgCO₂e (−2.46%). The previously missed `G9:RI` now captures 0.048 → 0.045 kgCO₂e/passenger-km on p.10 (−0.003, −6.25%).
- **AAHK:** Of 14 estimate pairs, eight changed. G9 now reports −400 tCO₂e/year for T2 and −80 MWh/year for pumps, correcting the earlier 1,000-fold overstatement. These are changes in estimates. Pump counts also changed, and T2 PV is a component of the project. Avoid adding these figures. R4 concerns the absence of a later financing split **in the packet**.
- **CLP:** All 12 loan references compare the facility columns on p.6 and pp.7–8. ETL02 shows 1,795 vs 1,514 and ETL04 shows 1,474 vs 1,413 (HK$ million). Both remain positive G6 findings, now `UNVERIFIED / NEEDS_REVIEW`. The reference calls for reconciliation: summary and use-of-proceeds balances may reflect different bases, repayments or reallocations. The report discusses reallocation on p.7. Neither discrepancy establishes an issuer error. The service tests separately cover a genuine same-context conflict.

**Separate designed controls:** 3/3 triggered on isolated copies of MTR project A: remove evidence link (G4), add 10 to the structured amount (G6), append a marker to the quote (G7). In default mode only this last probe uses excerpt text as its comparison target. Controls never enter detection scores.

**Timing:** Windows, CPython 3.13.3, one warm-up then 30 repetitions, `perf_counter_ns`, nearest-rank p95. Median/p95 per batch of three sequential `analyze_payload` calls: **7.529/11.328 ms** without page text; **39.836/67.915 ms** with cited pages. Includes graph construction, rules and engine quote checks. Excludes file I/O, PDF processing, request preparation, network and human work. Local timings vary with load.

## Audit trail and scope

[claims.py](claims.py) marks transcribed values with brackets removed before analysis. Dates represent report period ends; AAHK publication dates use [report-package releases](../05_Product_Bridge/verified_documents.csv). MTR and CLP publication dates remain unknown. Units such as HK$M and “tonnes of CO2e avoided annually” are standardized without changing magnitudes. Project and facility identifiers are curated. MTR and CLP use routing placeholders, with no ISIN attribution; the CLP rows are programme loans. AAHK covers the 2023 bond and related project estimates.

[cases.py](cases.py) defines the comparison set. [benchmark.py](benchmark.py) lists the author's positives explicitly, runs [engine_core](../07_Analysis_Service/engine_core.py) with live-style IDs and checks evidence links. All other listed comparisons expect absence. Each reporting group uses one unfiltered document-review request; the fixed as-of field is bookkeeping. No historical replay, discovery, extraction or human adjudication was performed. See the [prospective validation protocol](PROTOCOL.md).
