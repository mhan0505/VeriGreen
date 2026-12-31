# VeriGreen — demo walkthrough (2:47, engine 1.2.2)

**Live demo:** https://baseproduct.vercel.app/ · **Source:** https://github.com/mhan0505/VeriGreen · **Hosted engine:** https://verigreen-analysis.vercel.app

The English-captioned screen recording (1 January 2027) runs for **167.32 seconds** at 1280 × 720. It covers a live MTR analysis and three pinned AAHK replays. The recorder checked 12 milestones and reported zero page errors, unexpected console errors or hydration warnings. Timings below are approximate.

For the team workspace only: the recorder and source PDF live outside the public repository. Use a staging copy because recording replaces the video and stills. Set `DEMO_URL` to the running product URL to use a built preview.

```sh
# Default: product on :8080 and graph service on :8787
node submission/demo/record-demo-en.mjs
```

“DEV” means the five-document AAHK 2023 Green Bond (B001) integration pilot, not a certified gold benchmark.

## 0:00–0:12 — First run and three languages

A fresh browser starts with an empty workspace and asks **“First time using VeriGreen?”**. The header language selector switches **English → Tiếng Việt → 繁體中文（香港）**; the prompt, workspace and guide follow, and the choice is remembered on this device. Status badges are plain-language (e.g. `Supported`, `Needs human review`, `No alert`) with the raw machine enum shown small beside the label. Every finding card opens with a **Machine proposal** badge: the rule engine’s status is a proposal, not a human decision.

## 0:12–0:30 — Add a real bond and import its real report

**No, go to workspace** → **Add bond**:

- Issuer: **MTR Corporation Limited**
- Name: `MTRGB_CNY_340920 — CNY 3,000,000,000 2.75% Green Fixed Rate Notes due 2034`
- ISIN: `HK0001055620` (identity flagged **awaits source review**)
- Note: identity printed in the MTR Sustainable Finance Report 2024 p.3 Table 1 and p.14 Annex 1.

Then **Import PDF**: `MTR_Sustainable_Finance_Rpt_2024.pdf` (15 pages, 2024, `COMBINED_REPORT`, publisher MTR Corporation Limited). Publication date is left empty (UNKNOWN) because the report prints none. PDF.js parses the real PDF in the browser; 15 pages are stored with text, original bytes and SHA-256.

## 0:30–0:54 — Four claims with exact page evidence

Open the reader and capture four claims — each stores the verbatim quote, PDF page, bond, scope, basis, period and value:

| # | Page | Claim | Scope / basis | Metric | Value / unit |
| --- | --- | --- | --- | --- | --- |
| 1 | 10 | Railway-operation GHG emissions, 2023 | ISSUER / REPORTED_ACTUAL | Total GHG emissions from railway operation | 903,722,000 kgCO2e |
| 2 | 10 | Railway-operation GHG emissions, 2024 | ISSUER / REPORTED_ACTUAL | Total GHG emissions from railway operation | 881,474,236 kgCO2e |
| 3 | 2 | Sustainable-finance proceeds allocated to Eligible Investments, `HKD29.1 billion` | PORTFOLIO / REPORTED_ACTUAL | Sustainable finance proceeds allocated to Eligible Investments | 29.1 HKD billion |
| 4 | 3 | Table total `HKD 29,075,744,705` | PORTFOLIO / REPORTED_ACTUAL | Sustainable finance proceeds allocated to Eligible Investments | 29,075,744,705 HKD |

Claims 1 and 2 share one verbatim quote on p.10; claims 3 and 4 are the narrative rounding vs the table total for the same metric, period and scope. The GHG figure is issuer-level railway-operation emissions, not a bond-specific impact claim. Capture never marks a claim verified; all four stay pending human review.

## 0:54–1:08 — Live graph analysis

Back to library → **Findings** → clear the replay date → **Run analysis** (first run asks for consent: **I understand — allow graph analysis**; only workspace text is sent, PDF bytes and reviews stay local).

The **Engine status** panel states its sources explicitly:

- **Agent planner** — connected
- **Graph engine** — connected
- **Evidence integrity** — passed · 4/4 quotes verified on cited page · 4/4 claims carry evidence
- **Findings source** — live analysis

Provenance line: `verigreen-graph 1.2.2 · generic rules: active · 11 nodes / 20 edges`. Each finding says **Findings source: live graph service**.

## 1:08–1:47 — Live findings on the MTR workspace

On this workspace **three** findings fire (engine 1.2.2): **G1, G5 and G9**. They are ordered for triage — items that need human review first (G1, then G5, in engine order), then supported or no-alert findings (G9). A note above the list says the order is by machine proposal and that a human decision never changes it.

- **G1 — `UNVERIFIED` / `NEEDS_REVIEW` · unit change.** The same 2024 metric is reported once in `HKD billion` (p.2) and once in `HKD` (p.3). The graph flags the unit change before comparing values. Its audit trail shows the rule G1 and graph edge, request ID, provider `verigreen-graph 1.2.2`, graph size 11 nodes / 20 edges, PDF SHA-256, quote SHA-256 and “No human decision yet”; the p.3 quote opens PDF page 3 and highlights `29,075,744,705`.
- **G5 — `UNVERIFIED` / `NEEDS_REVIEW` · unknown publication date.** The source report prints no publication date, so its four claims are excluded from historical replay; the p.10 quote opens PDF page 10 and highlights `881,474,236`.
- **G9 — `SUPPORTED` / `NO` · period-over-period change (informational).** `rule_g9_period_change`: railway-operation GHG `903,722,000 → 881,474,236 kgCO2e`, absolute delta **−22,247,764** and **−2.46%**. A change indicator, not an alert.

**G6 does not fire — on purpose.** `HKD29.1 billion` and `HKD 29,075,744,705` agree within displayed rounding: the engine converts supported units and keeps the displayed precision, so it cannot call the pair a contradiction. No `YES` alert is raised anywhere in this workspace. Unknown or incompatible units are never treated as contradictions either.

## 1:47–2:03 — Human review and localisation

On **G1**, select decision **SUPPORTED** and record:

> HKD29.1 billion on p.2 is a rounded narrative figure; the table total HKD 29,075,744,705 on p.3 is the precise amount. Rounding difference flagged for human review, not a misstatement.

The G1 card keeps the machine proposal (`UNVERIFIED` / `NEEDS_REVIEW`) and displays a separate **Human decision: Supported**. Human review history is append-only and excluded from graph requests. After a review the previous analysis is marked stale. Run it again before including findings in a report.

Switch the interface to Tiếng Việt and 繁體中文（香港）: finding reasons, next actions, status labels and alert chips translate; claim text and PDF quotes stay verbatim.

## 2:03–2:37 — Pinned DEV replay 4 / 1 / 0

Clear the workspace (or a fresh browser), **Load DEV sample (AAHK 2023)**: 5 documents, 16 claims, 16 evidence, 16 pending reviews, 4 links. For pinned replay (`requestId` starts `run-dev-replay-`) the approved fixtures are returned and the generic rules are not applied:

- **31 Dec 2025** → `F-R1-B001` (status wording update, `SUPPORTED`/`NO`), `F-R2-B001` (T2 Concourse HK$6,051m → HK$6,177m, +126m / +2.1%, `SUPPORTED`/`NO`), `F-R3-B001` (energy unchanged; emissions 17,500 → 17,100 tCO₂e/year, −2.3%, `SUPPORTED`/`NO`), `F-R4-B001` (no 51/49 split at 31 Mar 2025 → `UNVERIFIED`/`NEEDS_REVIEW`). **Zero `YES` alerts**; triage order puts R4 first, then R1, R2, R3. **Check graph connection** shows the service is up while the findings source stays **approved replay file**.
- **01 Sep 2024** → only `F-R4-B001`.
- **15 Jan 2023** → explicit empty findings state.

## 2:37–2:47 — Closing card

**Three live findings. The reviewer decides.** The card summarises G1, G5 and G9, explains why G6 was suppressed and shows the 4 / 1 / 0 replay. The closing figures are 138 product tests, 39 browser checks and 41 hand-built evaluation cases. Cross-issuer accuracy remains unmeasured.

## Other controls available in the product (outside the main recording)

- **Review reminder** defaults to manual use. Optional auto-run requires an open tab, a due cadence, sources with claims and graph consent. Each cycle may use model quota. Failure pauses retries; only a completed graph comparison advances the last-run time.
- **OCR this page** runs in the browser on pages without selectable text. Check the preview and candidate table rows against the PDF. Confidence scores are heuristic; confirm or discard the text.
- **Audit log** in the sidebar lists reviewer actions (ids and counts only) and exports JSON.

The separate 16-second companion clip shows a scoped helper answer and an agent cycle on a synthetic Helios Solar example. It is separate from the MTR/AAHK recording.

## Verified counts (1 January 2027)

| Item | Value |
| --- | ---: |
| Graph engine version | `verigreen-graph 1.2.2` (R1–R4, G1–G9); hosted `/health` 1.2.2 |
| MTR report pages imported | 15 |
| MTR claims captured | 4 (2 on p.10, 1 on p.2, 1 on p.3) |
| Live findings on MTR workspace | G1 `UNVERIFIED`/`NEEDS_REVIEW`, G5 `UNVERIFIED`/`NEEDS_REVIEW`, G9 `SUPPORTED`/`NO`; **no G6, no `YES`** |
| DEV pack | 5 documents · 16 claims · 16 evidence · 4 links · 0 seeded reviews |
| Pinned findings, replay 31/12/2025 | 4 (3 `SUPPORTED`/`NO`, 1 `UNVERIFIED`/`NEEDS_REVIEW`); 0 `YES` |
| Findings, replay 01/09/2024 / 15/01/2023 | 1 (`F-R4-B001`) / 0 |
| Service tests / hand-built evaluation | all pass / 41 of 41 cases |
| Real-document benchmark (`run_real_benchmark.py`) | 9 of 9 checks on the one MTR 2024 report (single report, placeholder bond id `B-MTR-BENCH`) |
| Product unit tests | 138/138 (`npm run test:product`) |
| Product QA | 39 checks on dev and 39 on the built preview, including configured model calls. See the two `screenshots/product-*-qa.json` files. |
| Other coverage | Unit tests cover the OCR table heuristic, schedules, local tenant scoping, audit and route guards. Browser QA includes consent refusal and a simulated failed auto-run. |

## What this demo is not

- Not a certified gold benchmark or a market-wide validation; the DEV pack is one issuer, one bond, five documents, 16 claims. The real-document benchmark is one report (issuer-level portfolio figures, placeholder bond id).
- G6 is not raised on the MTR rounding pair: `HKD29.1 billion` and `HKD 29,075,744,705` agree within displayed rounding, so the engine does not call it a contradiction. G5 records a missing publication date; G9 is informational. Nothing here is a conclusion of misstatement.
- No greenwashing, fraud, breach or compliance conclusion; no investment, legal or financial advice. No `YES` alert is asserted in the DEV pilot or in the MTR workspace.
- OCR is optional and downloads English language data from a CDN unless `VITE_OCR_LANG_PATH` is set. The workspace is browser-local. Optional tenant namespacing does not provide server-side storage or synchronisation. An open tab can recheck existing records; there is no closed-tab scheduler or live feed.
