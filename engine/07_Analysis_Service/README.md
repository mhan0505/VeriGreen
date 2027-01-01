# 07_Analysis_Service — VeriGreen graph runtime

FastAPI wrapper that turns the reviewed graph pipeline into the local service
the web app calls at `http://127.0.0.1:8787` (`VITE_ANALYSIS_URL`).

```
AnalysisRequest (sentinel-analysis-v1)
  -> 06_Graph/minhanh/build_graph.py   (sentinel-graph-v1 validation + graph)
  -> 06_Graph/baohan/run_rules.py      (domain rules R1–R4, unchanged)
  -> generic_rules.py                  (structural rules G1-G9)
  -> AnalysisResult (sentinel-analysis-v1) + engine provenance
```

## Run

```powershell
cd 07_Analysis_Service  # from the extracted pack or the repository's engine directory
python -m uvicorn analysis_api:app --host 127.0.0.1 --port 8787
```

Requires Python 3.13 with `fastapi`, `uvicorn` and (for the test client) `httpx`.

## G6 review and numeric corrections · 1 January 2027 · engine 1.2.2

**The version string remains `1.2.2` for compatibility.** Both HTTP entry points use `engine_core.health_payload()`. At startup it hashes the exact bytes of the imported `generic_rules.py`, including line endings. Compare `/health` → `genericRulesSha256` with `13f34f7d1aa81cc4c33ab308fe154609ce467472b8d70b4fb6b7efcf2f720905` for this revision (UTF-8, LF). This identifies one file only. Verify the deployed `/analyze` separately using live request IDs, since the pinned DEV route skips G1–G9.

- G6 still compares numeric values beyond rounding within each bond, metric, event type, scope, scope description, basis and period. A difference defaults to `UNVERIFIED / NEEDS_REVIEW`. For `CONTRADICTED / YES`, the event dates must also agree, the scope and basis must be known, and each claim must have one unambiguous source row. The rows must be unique, adjacent complete lines on the same document page with the same label, explicit metric, value and unit. A heading or blank line separates contexts. OCR, flagged extraction uncertainty, missing page text and cross-page or cross-document differences stay in review.
- There are no table or section IDs in the evidence schema. This conservative text check can defer genuine conflicts and cannot recover layout lost during PDF extraction. G6 selects one pair per group, preferring a demonstrated conflict, and cites just that pair. The reviewer should check source headings, dates and accounting basis. Different claim bases remain separate; G8 handles commitments versus actuals.
- The field benchmark (`engine/08_Field_Benchmark` in the public repository) now produces 13 `NO`, 7 `NEEDS_REVIEW`, 0 `YES`. The two CLP differences remain findings for reconciliation. The synthetic evaluation retains its inputs and finding IDs; assertions for preliminary/restated and cross-page examples now expect review. Separate service and numeric regression tests exercise a same-context `YES` and a later qualifying pair in a larger group.

- G6, G8 and G9 use the same unit scale, dimension and rounding precision. G9 converts its base-unit difference back to **each displayed unit**. In the earlier build, 17,500 → 17,100 tCO2e/year incorrectly displayed −400,000; the corrected G9 gives **−400 tCO2e/year (−2.29%)**. Percentage calculations use the common base units.
- G9 separates totals, annualized values, passenger-km and electricity intensities before choosing endpoints. It also separates CO2 from CO2e, projects, event types and bases. Unsupported denominators are skipped. MTR's reported 0.048 → 0.045 kgCO2e/passenger-km now gives **−0.003 (−6.25%)** when those intensity claims are supplied.
- The standard four-claim MTR demonstration below retains the G1 unit review, G5 missing-date review and G9 informational change. Replay requests still bypass generic rules. The three pinned FastAPI response bodies were compared before and after the correction and remained byte-identical.

## Endpoints

| Method | Path      | Purpose                                                    |
|--------|-----------|------------------------------------------------------------|
| GET    | `/health` | Engine name/version, contract, rule lists and `genericRulesSha256` |
| POST   | `/analyze`| Runs the pipeline on an `AnalysisRequest`, returns findings |

CORS allows browser calls from the web app (`allow_origins=["*"]`). The service
holds no credentials, writes nothing and only echoes workspace data back as
source-linked findings.

## Determinism / pinned replay

When `requestId` starts with `run-dev-replay-`, generic rules G1-G9 are skipped
so the approved DEV fixtures stay byte-identical (4 findings at 2025-12-31,
1 at 2024-09-01, 0 at 2023-01-15). Live workspaces (user-added bonds) run both
layers. The result carries an `engine` object (`name`, `version`,
`genericApplied`, `graphNodes`, `graphEdges`) that the web app keeps as
display-only provenance after contract validation.

## Generic rules (G1-G9)

Built on the graph that `build_graph` already validates (node ids, evidence
references, dates). Findings keep the same contract as domain findings:
`claimIds` and `evidenceIds` resolve inside the workspace, and every cited
evidence id belongs to one of the cited claims.

| Rule | Trigger                                                                 | Status / alert                  |
|------|-------------------------------------------------------------------------|---------------------------------|
| G1   | Same bond + metric (same scope) reports a different `unit` across periods | `UNVERIFIED` / `NEEDS_REVIEW`  |
| G2   | Same bond + metric appears under more than one `scope`                   | `UNVERIFIED` / `NEEDS_REVIEW`   |
| G3   | Same bond + metric changes `basis` (e.g. estimate → reported actual)     | `SUPPORTED` / `NO`              |
| G4   | A claim has no evidence record (defensive; schema validation rejects it earlier) | `UNVERIFIED` / `NEEDS_REVIEW` |
| G5   | Source document has no `publicationDate` (excluded from historical replay)| `UNVERIFIED` / `NEEDS_REVIEW`  |
| G6   | Same-period numerical discrepancy beyond rounding | `UNVERIFIED` / `NEEDS_REVIEW`; `CONTRADICTED` / `YES` only for matching source rows as above |
| G7   | An evidence quote is not found in the cited page text carried in the request (server-side re-check; fires only for payloads that bypass client validation) | `UNVERIFIED` / `NEEDS_REVIEW` |
| G8   | A `COMMITMENT` claim and a `REPORTED_ACTUAL` claim for the same metric/bond/scope/period exist and the reported value is below the commitment | `UNVERIFIED` / `NEEDS_REVIEW` |
| G9   | A climate metric (emissions/GHG/energy/intensity) changes across reporting periods beyond rounding precision — informational, never a contradiction | `SUPPORTED` / `NO` |

Since engine 1.2.0 the pipeline is shared between serving surfaces through
`engine_core.py` (pure stdlib): `analysis_api.py` (FastAPI) and the packaged
Vercel function (`vercel_deploy/`, https://verigreen-analysis.vercel.app —
`GET /health`, `POST /analyze`) run the identical code, and the response adds
`engine.quotesChecked` / `quotesMismatched` / `quotesUnchecked` provenance.
Metrics are grouped by a normalised key (`metric_group_key`: NFKC, casefold,
punctuation folded, word order-insensitive), so spelling variants of one metric
("Proceeds Allocated" vs "allocated_proceeds") join one chain; verbatim metric
names are always kept in finding reasons.

Reason/nextAction text uses fixed Vietnamese templates with verbatim metadata
(ids, metric, dates, values). The web app localises EN/ZH-HK by matching the
template skeletons in `src/components/product/messages.ts`
(`dynamicFindingTemplates` / `dynamicNextTemplates`).

## Tests and hand-built evaluation

```powershell
python test_service.py                 # deterministic contract/service checks
python test_numeric_rules.py           # 13 context, precision, dimension and display checks
python evaluation\run_evaluation.py    # synthetic and MTR regression cases
python evaluation\run_real_benchmark.py  # optional: original MTR PDF in the team workspace and PyMuPDF required
```

`run_real_benchmark.py` is a **separate** real-document benchmark over the
actual `MTR_Sustainable_Finance_Rpt_2024.pdf`: it confirms each ground-truth
figure exists on the cited page, checks G9 reports the 2023→2024 GHG change
(`903,722,000 → 881,474,236 kgCO2e`, −2.46%), confirms a tonne/kg restatement
does not raise a false G6, and confirms a tampered quote is caught server-side
by G7. It is one issuer-level document with reviewer-verified quotes — not a
gold-labelled accuracy benchmark across issuers — and its bond id is a
placeholder because the report does not attribute figures to a single bond.
Outputs: `evaluation/real_benchmark_report.json` / `.md`. Outside the team workspace, set `MTR_REPORT_PDF` to the absolute path of the original M24 PDF listed in [the source manifest](../08_Field_Benchmark/sources.json) before running this optional check. Confirm its SHA-256 first. The offline transcription benchmark runs without a PDF.

`test_service.py` covers: pinned DEV replay (R-only, `genericApplied=false`),
DEV live request (R1–R4 plus informational G9), a schema-valid non-AAHK synthetic workspace
where G1/G2/G3/G5/G6 fire (G4 stays defensive), fuzzy metric-name joining,
out-of-enum scope/eventType/basis rejection (422), server-side quote
verification (G7) and the commitment-gap rule (G8), replay byte-identity and
malformed request rejection (422).

`evaluation/` is a **hand-built evaluation suite** — 41 cases: synthetic
workspaces plus the `real_data_mtr` family labelled from verified quotes of
the real MTR Sustainable Finance Report 2024. Its report describes only those
cases and is not an accuracy claim on real issuer data.

## Live demo (real non-AAHK data)

`demo_claims_candidates.md` records two real MTR PDFs (CNY 2034 green note,
ISIN HK0001055620) and quotes/pages verified against the app's own PDF text
extraction. In the web app: **Add bond** → **Import PDF**
(`MTR_Sustainable_Finance_Rpt_2024.pdf`, 15 pages, publication date left
unknown) → capture four claims (page 10: railway-operation GHG emissions 2023
and 2024; page 2 and page 3: sustainable-finance proceeds allocated to Eligible
Investments, narrative `HKD29.1 billion` vs table total `HKD 29,075,744,705`) →
clear the replay date → **Run analysis** with the service up. The live request
returns three findings from the generic layer:

| Rule | Status / alert | Meaning |
|------|----------------|---------|
| G1 | `UNVERIFIED` / `NEEDS_REVIEW` | unit changed `HKD billion` → `HKD` between two claims of the same metric |
| G5 | `UNVERIFIED` / `NEEDS_REVIEW` | the source report prints no publication date, so it is excluded from historical replay and flagged for review |
| G9 | `SUPPORTED` / `NO` | informational: railway-operation GHG emissions changed from 903,722,000 to 881,474,236 kgCO2e (−2.46%) between 2023 and 2024 — a change, not a contradiction |

The two allocations agree within the displayed rounding. G1 flags the change
of units for review. No G6 or YES alert is raised. A failed provider cannot
generate a new finding; the recorded browser checks used a running service.

## Known limits

- G4 is defensive: the client's workspace schema requires at least one evidence
  id per claim, so G4 only fires on a payload the client itself rejects (the
  synthetic suite checks that path explicitly).
- G7 checks quotes against the page text included in the request. The service
  does not independently retrieve the original PDF or authenticate its contents.
- The browser excludes undated documents from historical replay. Live review
  without a cutoff retains undated documents so G5 can flag them.

## Files

- `analysis_api.py` — FastAPI app (`/health`, `/analyze`).
- `generic_rules.py` — G1–G9 layer over the validated graph.
- `test_service.py` — deterministic checks (TestClient).
- `evaluation/` — hand-built regression cases, single-report benchmark and generated reports.
- The supporting pack includes `demo_claims_candidates.md` with candidate quotes and page numbers. The original MTR report is held separately.
# Numeric comparison correction — 31 December 2026 (engine 1.2.1)

The MTR
`29.1 HKD billion` / `29,075,744,705 HKD` pair now produces G1 + G5,
with **no G6 contradiction and no YES alert**. G6 converts supported currency
scales, CO2e/mass and energy units with Decimal before comparing values.
Differences within half the coarser displayed precision are not contradictions.
Unrecognised, missing or incompatible units and nonnumeric values cannot
establish G6. No FX conversion is inferred. Same-basis comparisons are separated
by scope description; an extra commitment no longer suppresses actual-vs-actual
conflicts. G8 uses the same comparability and rounding checks across candidate
pairs. The 41-case hand-built evaluation now contains 46 expected findings.

# Engine 1.2.2 — G5 review flag and G9 period-change (31 December 2026)

- G5 (undated source document) changed from `SUPPORTED` / `NO` to
  `UNVERIFIED` / `NEEDS_REVIEW`: an unknown publication date is missing
  metadata a reviewer must resolve, not a pass. Replay fixtures stay
  byte-identical because generic rules are skipped for `run-dev-replay-*`.
- G9 is new: it reports a period-over-period change of a climate metric
  (emissions/GHG/energy/intensity) as an informational `SUPPORTED` / `NO`
  finding with the absolute and percentage delta. It only compares chains
  sharing bond, metric, scope and basis, skips values within rounding
  precision, never fires on monetary metrics, and never raises a `YES` or
  `NEEDS_REVIEW` alert. On the real MTR page-10 claims it reports
  `903,722,000 → 881,474,236 kgCO2e` as `−2.46%`; the G1/G5 MTR rounding
  pair has no G6/YES.
- The evaluation suite treats G9 as informational (not counted as a false
  positive) and adds an explicit MTR G9 assertion.

Run `python test_numeric_rules.py`, `python test_service.py` and
`python evaluation/run_evaluation.py`. These are regression/evaluation checks,
not a measured real-world accuracy claim.

