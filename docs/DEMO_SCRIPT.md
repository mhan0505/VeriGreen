# VeriGreen — 3-minute demo (script v2, engine 1.2.2)

**Live demo:** https://baseproduct.vercel.app/ · **Source:** https://github.com/mhan0505/VeriGreen · **Hosted engine:** https://verigreen-analysis.vercel.app

This script describes the **current** product (engine 1.2.2, `R1–R4 + G1–G9`). The 2:55 video previously recorded on 31 December 2026 shows the older UI (engine 1.2.0, raw-enum badges) and must be replaced with a new recording that follows this script. Running the same flow by hand works at the live demo; the recording can use the hosted engine (`VITE_ANALYSIS_URL=https://verigreen-analysis.vercel.app`) so no local Python service is needed. “DEV” means the five-document AAHK 2023 Green Bond (B001) integration pilot, not a certified gold benchmark.

## 0:00–0:17 — First run and three languages

A fresh browser starts with an empty workspace and asks **“First time using VeriGreen?”**. The header language selector switches **English → Tiếng Việt → 繁體中文（香港）**; the prompt, workspace and guide follow, and the choice is remembered on this device. Status badges and alert chips are plain-language (e.g. `Supported`, `Needs human review`, `No alert`) with the machine code shown small and in the tooltip; source quotes and issuer names stay verbatim.

## 0:17–0:33 — Add a real bond and import its real report

**No, go to workspace** → **Add bond**:

- Issuer: **MTR Corporation Limited**
- Name: `MTRGB_CNY_340920 — CNY 3,000,000,000 2.75% Green Fixed Rate Notes due 2034`
- ISIN: `HK0001055620` (identity flagged **awaits source review**)
- Note: identity printed in the MTR Sustainable Finance Report 2024 p.3 Table 1 and p.14 Annex 1.

Then **Import PDF**: `MTR_Sustainable_Finance_Rpt_2024.pdf` (15 pages, 2024, `COMBINED_REPORT`, publisher MTR Corporation Limited). Publication date is left empty (UNKNOWN) because the report prints none. PDF.js parses the real PDF in the browser; 15 pages are stored with text, original bytes and SHA-256.

## 0:33–0:58 — Four claims with exact page evidence

Open the reader and capture four claims — each stores the verbatim quote, PDF page, bond, scope, basis, period and value:

| # | Page | Claim | Scope / basis | Metric | Value / unit |
| --- | --- | --- | --- | --- | --- |
| 1 | 10 | Railway-operation GHG emissions, 2023 | ISSUER / REPORTED_ACTUAL | Total GHG emissions from railway operation | 903,722,000 kgCO2e |
| 2 | 10 | Railway-operation GHG emissions, 2024 | ISSUER / REPORTED_ACTUAL | Total GHG emissions from railway operation | 881,474,236 kgCO2e |
| 3 | 2 | Sustainable-finance proceeds allocated to Eligible Investments, `HKD29.1 billion` | PORTFOLIO / REPORTED_ACTUAL | Sustainable finance proceeds allocated to Eligible Investments | 29.1 HKD billion |
| 4 | 3 | Table total `HKD 29,075,744,705` | PORTFOLIO / REPORTED_ACTUAL | Sustainable finance proceeds allocated to Eligible Investments | 29,075,744,705 HKD |

Claims 1 and 2 share one verbatim quote on p.10; claims 3 and 4 are the narrative rounding vs the table total for the same metric, period and scope. The GHG figure is issuer-level railway-operation emissions, not a bond-specific impact claim. Capture never marks a claim verified; all four stay pending human review.

## 0:58–1:13 — Live graph analysis

Back to library → **Findings** → clear the replay date → **Run analysis** (first run asks for consent: **Allow graph analysis**; only workspace text is sent, PDF bytes and reviews stay local).

The **Engine status** panel states its sources explicitly:

- **Agent planner** — connected
- **Graph engine** — connected
- **Evidence integrity** — passed · 4/4 quotes verified on cited page · 4/4 claims carry evidence
- **Findings source** — live analysis

Provenance line: `verigreen-graph 1.2.2 · generic rules: active · 11 nodes / 20 edges`. Each finding says **Findings source: live graph service**.

## 1:13–1:55 — Live findings on the MTR workspace

On this workspace **G9, G1, G5 and G6** fire (engine 1.2.2 adds the informational period-change rule G9):

- **G9 — `SUPPORTED` / `NO` · period-over-period change (informational).** `rule_g9_period_change`: railway-operation GHG `903,722,000 → 881,474,236 kgCO2e`, absolute delta **−22,247,764** and **−2.46%**. This is an informational change indicator, not an alert.
- **G6 — `CONTRADICTED` / `YES` · same period, two precisions.** p.2 `HKD29.1 billion` vs p.3 `HKD 29,075,744,705`. A rounding/precision mismatch **flagged for human review, not a misstatement call**. Audit trail shows rule, graph edge, request ID, provider, graph size, PDF SHA-256, quote SHA-256 and decision history; **Open cited page** opens p.3 and highlights `29,075,744,705`.
- **G5 — `UNVERIFIED` / `NEEDS_REVIEW` · unknown publication date (engine 1.2.2).** A missing publication date can no longer be reported as `SUPPORTED`; the source report prints no date, so the claim is excluded from historical replay and flagged for human review.
- **G1 — `UNVERIFIED` / `NEEDS_REVIEW` · unit change.** The same 2024 metric is reported in `HKD billion` and in `HKD`; the graph flags the unit change before comparing values.

The raw machine status remains visible beside the plain-language label (tooltip: “Machine signal: …”), so the reviewer never loses the exact rule output.

## 1:55–2:11 — Human review and localisation

On G6, select claim **C004**, decision **SUPPORTED**, and record:

> HKD29.1 billion on p.2 is a rounded narrative figure; the table total HKD 29,075,744,705 on p.3 is the precise amount. Rounding difference flagged for human review, not a misstatement.

The notice says **“Human review recorded. Earlier decisions remain in the history.”**; the badge shows **Resolved: Supported** with “· Human decision”; the story shows **Handled by: SUPPORTED**; the graph finding stays `CONTRADICTED`. Review decisions are append-only and never enter the analysis request.

Switch the interface to Tiếng Việt and 繁體中文（香港）: finding reasons, next actions, status labels and alert chips translate; claim text and PDF quotes stay verbatim.

## 2:11–2:36 — Pinned DEV replay 4 / 1 / 0

Clear the workspace (or a fresh browser), **Load DEV sample (AAHK 2023)**: 5 documents, 16 claims, 16 evidence, 16 pending reviews, 4 links. The sidebar **Audit log** shows the import (`workspace.import · pack=DEV documents=5 claims=16`) and can export `verigreen-audit-log.json`. For pinned replay (`requestId` starts `run-dev-replay-`) the service skips generic rules and returns the approved fixtures:

- **31 Dec 2025** → `F-R1-B001` (status wording update, `SUPPORTED`/`NO`), `F-R2-B001` (T2 Concourse HK$6,051m → HK$6,177m, +126m / +2.1%, `SUPPORTED`/`NO`), `F-R3-B001` (energy unchanged; emissions 17,500 → 17,100 tCO₂e/year, −2.3%, `SUPPORTED`/`NO`), `F-R4-B001` (no 51/49 split at 31 Mar 2025 → `UNVERIFIED`/`NEEDS_REVIEW`). **Zero `YES` alerts**; badge chips read `No alert` (×3) and `Needs human review` (×1).
- **01 Sep 2024** → only `F-R4-B001`.
- **15 Jan 2023** → explicit empty findings state.

## 2:36–2:55 — Optional add-ons to show (if time allows) and closing

If time allows, show one of the new capabilities briefly:

- **Agent panel → Review reminder**: choose `Weekly`; a local reminder appears (“This is a local reminder, not a background job”) — no network call, nothing runs until you press Run monitoring cycle.
- **OCR this page** appears only on a page with no selectable text; it runs Tesseract on this device, shows a preview with confidence, and requires **Use this OCR text / Discard** before anything is saved.
- **Audit log** in the sidebar lists reviewer actions (ids and counts only) and exports JSON.

Closing: four live findings on one real report, zero invented verdicts; pinned replay 4 / 1 / 0 with zero YES alerts; 119 unit tests, 41-case hand-built evaluation plus a 9-check real-document benchmark on the MTR report (single report, not a cross-issuer accuracy claim).

## Verified counts (31 Dec 2026)

| Item | Value |
| --- | ---: |
| Hosted engine version | `verigreen-graph 1.2.2` (R1–R4, G1–G9) |
| MTR report pages imported | 15 |
| MTR claims captured | 4 (2 on p.10, 1 on p.2, 1 on p.3) |
| Live findings on MTR workspace | G9 (informational), G1, G5, G6 (`verigreen-graph 1.2.2`) |
| DEV pack | 5 documents · 16 claims · 16 evidence · 4 links · 0 seeded reviews |
| Pinned findings, replay 31/12/2025 | 4 (3 `SUPPORTED`/`NO`, 1 `UNVERIFIED`/`NEEDS_REVIEW`); 0 `YES` |
| Findings, replay 01/09/2024 / 15/01/2023 | 1 (`F-R4-B001`) / 0 |
| Service tests / hand-built evaluation | all pass / 41 of 41 cases |
| Real-document benchmark (`run_real_benchmark.py`) | 9 of 9 checks on the one MTR 2024 report (single report, placeholder bond id `B-MTR-BENCH`) |
| Product unit tests | 119/119 (`npm run test:product`) |
| Product QA script | `scripts/product-qa.mjs` updated to the new UI; the report-generation step needs a working SCNet key/quota |
| OCR / schedule / tenant / server guards | covered by unit tests (ocr 2, schedule 5, tenant 5, audit 4, server-guard suite) and manual QA |

## What this demo is not

- Not a certified gold benchmark or a market-wide validation; the DEV pack is one issuer, one bond, five documents, 16 claims. The real-document benchmark is one report (issuer-level portfolio figures, placeholder bond id).
- G6 is a precision/rounding mismatch flagged for human review, **not** a proven misstatement. G5 records a missing publication date; G9 is informational.
- No greenwashing, fraud, breach or compliance conclusion; no investment, legal or financial advice. No `YES` alert is asserted in the DEV pilot.
- Not OCR-by-default (OCR is opt-in, client-side, requires confirmation, and downloads `eng.traineddata` from a CDN unless `VITE_OCR_LANG_PATH` is set), not live/scheduled ingestion (the reminder is local only), not server-side multi-user storage (tenant scoping is client-side and feature-flagged; auth is off by default). State lives in the demo browser’s IndexedDB.
- The old 31 Dec recording (engine 1.2.0 G1–G8, raw-enum badges, 37 QA checks) is superseded and should not be submitted as current evidence.
