# VeriGreen — 3-minute demo

**Live demo:** https://baseproduct.vercel.app/ · **Source:** https://github.com/mhan0505/VeriGreen

This is the script behind `submission/demo/VeriGreen_demo.webm` (2:50, 1280×720, English captions, no voice-over). The same flow can be run by hand from the workspace. “DEV” means the five-document AAHK 2023 Green Bond (B001) integration pilot, not a certified gold benchmark. The live half of the recording uses the local Python graph service `07_Analysis_Service` at `http://127.0.0.1:8787/` (`/health`, `/analyze`); on the public deployment that service is not hosted, so a live workspace shows an explicit empty state and the pinned replay is used. AI extraction/report need a server-side `SCNET_API_KEY`, which is intentionally not set on the public deployment.

## 0:00–0:17 — First run and three languages

A fresh browser starts with an empty workspace and asks **“First time using VeriGreen?”**. The header language selector switches **English → Tiếng Việt → 繁體中文（香港）**; the prompt, workspace and guide follow and the choice is remembered on this device (`verigreen.language`). Source quotes, claim wording and issuer/report titles are never rewritten.

## 0:17–0:33 — Add a real bond and import its real report

**No, go to workspace** → **Add bond**:

- Issuer: **MTR Corporation Limited**
- Name: `MTRGB_CNY_340920 — CNY 3,000,000,000 2.75% Green Fixed Rate Notes due 2034`
- ISIN: `HK0001055620`
- Note: identity printed in the MTR Sustainable Finance Report 2024 p.3 Table 1 and p.14 Annex 1, matching terms in the HKEX Notice of Listing `2024092000589.pdf` p.1; **identity awaits source review**.

Then **Import PDF**: `MTR_Sustainable_Finance_Rpt_2024.pdf` (15 pages, 2024, `COMBINED_REPORT`, publisher MTR Corporation Limited). The publication date is left **empty (UNKNOWN)** because the report prints no publication date; the app never guesses one. PDF.js parses the real PDF in the browser; 15 pages are stored with their text, original bytes and SHA-256.

## 0:33–0:58 — Four claims with exact page evidence

Open the document reader and capture four claims. Each capture stores the exact quote, the PDF page, the bond, scope, basis, period and value:

| # | Page | Claim | Scope / basis | Metric | Value / unit |
| --- | --- | --- | --- | --- | --- |
| 1 | 10 | Railway-operation GHG emissions, 2023 | ISSUER / REPORTED_ACTUAL | Total GHG emissions from railway operation | 903,722,000 kgCO2e |
| 2 | 10 | Railway-operation GHG emissions, 2024 | ISSUER / REPORTED_ACTUAL | Total GHG emissions from railway operation | 881,474,236 kgCO2e |
| 3 | 2 | Sustainable-finance proceeds allocated to Eligible Investments, `HKD29.1 billion` | PORTFOLIO / REPORTED_ACTUAL | Sustainable finance proceeds allocated to Eligible Investments | 29.1 HKD billion |
| 4 | 3 | The table total `HKD 29,075,744,705` | PORTFOLIO / REPORTED_ACTUAL | Sustainable finance proceeds allocated to Eligible Investments | 29,075,744,705 HKD |

Claims 1 and 2 share one verbatim quote on p.10; claims 3 and 4 are the narrative rounding and the table total for the same metric, period and scope. The GHG figure is issuer-level railway-operation emissions, not a bond-specific impact claim — the scope description says so. Capture never marks a claim verified; all four stay pending human review.

## 0:58–1:13 — Live graph analysis

Back to library → **Findings** → clear the replay date (historical replay excludes undated documents) → **Run analysis**. The browser sends a `sentinel-analysis-v1` request to the local service at `http://127.0.0.1:8787/analyze`.

The **Engine status** panel states its sources explicitly, never a generic “AI analysing” spinner:

- **Agent planner** — connected
- **Graph engine** — connected
- **Evidence integrity** — passed · 4/4 quotes verified on cited page · 4/4 claims carry evidence
- **Findings source** — live analysis

and the provenance line `verigreen-graph 1.1.0 · generic rules: active · 11 nodes / 20 edges`. Each finding says **Findings source: live graph service**. With the service stopped the same request returns an explicit empty state — no finding is invented.

## 1:13–1:55 — Three live findings: G6, G5, G1

- **G6 — `CONTRADICTED` / `YES` · same period, two precisions.** p.2 says `HKD29.1 billion`, p.3 says `HKD 29,075,744,705` for 2024. This is a rounding/precision mismatch **flagged for human review, not a misstatement call**.
  - **Audit trail**: rule G6, graph edge, request ID, provider `verigreen-graph 1.1.0`, 11 nodes / 20 edges, PDF SHA-256, quote SHA-256, import time, human decision history.
  - **Open cited page**: the p.3 quote opens PDF page 3 and highlights `29,075,744,705`.
- **G5 — `SUPPORTED` / `NO` · unknown publication date.** The source report has no verified publication date, so its claims are excluded from historical replay. The p.10 quote opens PDF page 10 and highlights `881,474,236` inside the issuer’s own sentence.
- **G1 — `UNVERIFIED` / `NEEDS_REVIEW` · unit change.** The same 2024 metric is reported in `HKD billion` and in `HKD`; the graph flags the unit change before comparing values.

## 1:55–2:11 — Human review and localisation

On G6, select claim **C004**, decision **SUPPORTED**, and record:

> HKD29.1 billion on p.2 is a rounded narrative figure; the table total HKD 29,075,744,705 on p.3 is the precise amount. Rounding difference flagged for human review, not a misstatement.

The notice says **“Human review recorded. Earlier decisions remain in the history.”**; the story shows **Handled by: SUPPORTED** with the reason and date; the graph finding stays `CONTRADICTED`. Review decisions are append-only and never enter the analysis request.

Switch the interface to Tiếng Việt and 繁體中文（香港）: the live G1/G5/G6 reasons and next actions translate; claim text and PDF quotes stay verbatim.

## 2:11–2:36 — Pinned DEV replay 4 / 1 / 0

Clear IndexedDB, reload, **Load DEV sample (AAHK 2023)**: 5 documents, 16 claims, 16 evidence records, 16 pending reviews, 4 links. For pinned replay (`requestId` starts `run-dev-replay-`) the service skips generic rules and returns the approved fixtures:

- **31 Dec 2025** → `F-R1-B001` (allocation-status wording update, `SUPPORTED/NO`), `F-R2-B001` (T2 Concourse HK$6,051m → HK$6,177m, +126m / +2.1%, `SUPPORTED/NO`), `F-R3-B001` (energy 45,000 MWh unchanged; emissions 17,500 → 17,100 tCO₂e/year, −2.3%; `SUPPORTED/NO`), `F-R4-B001` (no 51/49 split for 31 Mar 2025 in the pack → `UNVERIFIED/NEEDS_REVIEW`). **Zero `YES` alerts**; engine status shows `generic rules: skipped for pinned replay · 43 nodes / 80 edges`.
- **01 Sep 2024** → only `F-R4-B001`.
- **15 Jan 2023** → explicit empty findings state.

## 2:36–2:50 — Closing

Three live findings, zero invented verdicts; pinned replay 4 / 1 / 0 with zero YES alerts; 67 unit tests, 29/29 browser QA (dev and built), and a 30-case **synthetic** evaluation suite (synthetic only — not an accuracy claim on issuer data).

## Verified counts

| Item | Value |
| --- | ---: |
| MTR report pages imported | 15 |
| MTR claims captured | 4 (2 on p.10, 1 on p.2, 1 on p.3) |
| Live findings (MTR, replay date cleared) | 3: G1, G5, G6 |
| Live graph | 11 nodes / 20 edges; `verigreen-graph 1.1.0`; generic rules active |
| Evidence integrity | 4/4 quotes verified on cited page; 4/4 claims carry evidence |
| DEV pack | 5 documents · 16 claims · 16 evidence · 4 links · 0 seeded reviews |
| Pinned findings, replay 31/12/2025 | 4 (3 `SUPPORTED`/`NO`, 1 `UNVERIFIED`/`NEEDS_REVIEW`); 0 `YES` |
| Findings, replay 01/09/2024 | 1 (`F-R4-B001`) |
| Findings, replay 15/01/2023 | 0 |
| Service tests / synthetic evaluation | all pass / 30 of 30 hand-built synthetic cases (not accuracy on real data) |
| Product QA | 29 checks on dev and built output; `applicationErrors: []` |
| Unit / graph / rule tests | 67 / 11 / 6 |

## What this demo is not

- Not a certified gold benchmark or a market-wide validation; the DEV pack is one issuer, one bond, five documents, 16 claims.
- G6 (and the G1/G6 pair) is a precision/unit mismatch flagged for human review, **not** a proven misstatement. G5 records a missing publication date; it is not a finding against the issuer.
- No greenwashing, fraud, breach or compliance conclusion; no investment, legal or financial advice. No `YES` alert is asserted in the DEV pilot.
- The demo does not show AI extraction or report generation (paid SCNet calls); Product QA covers both separately. The live graph service is local-only, not hosted on the public deployment.
- Not OCR, not live/scheduled ingestion, not server-side multi-user storage. State lives in the demo browser’s IndexedDB.
