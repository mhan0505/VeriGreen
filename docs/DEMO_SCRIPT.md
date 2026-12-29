# VeriGreen — 3-minute demo

**Live demo:** https://baseproduct.vercel.app/ · **Source:** https://github.com/mhan0505/VeriGreen

This is the script behind `submission/demo/VeriGreen_demo.webm` (2:51, 1280×720, English captions, no voice-over). The same flow can be run by hand from the workspace. “DEV” means the five-document AAHK 2023 Green Bond (B001) integration pilot, not a certified gold benchmark. On the public deployment the pinned replay, onboarding, tour, languages, evidence, review and export work; AI extraction/report need a server-side `SCNET_API_KEY`, which is intentionally not set there.

## 0:00–0:25 — The problem and a first-run workspace

Green-bond allocation and impact disclosures arrive across multiple reports and reporting periods. A useful review needs to connect the statements over time while keeping each quote, date and scope attached to its source.

On a fresh browser the workspace is empty and asks **“First time using VeriGreen?”** — a first-run guide is offered, not forced. **No, go to workspace** skips it; **Show me the controls** starts the guided tour. **Quick guide** in the header reopens the tour at any time.

## 0:25–0:50 — Three languages

Use the header language selector: **English → Tiếng Việt → 繁體中文（香港）**. The workspace, the first-run prompt and the guided tour translate; finding reasons and next actions follow the interface language. The choice is remembered on this device (`verigreen.language`). Source quotes, claim wording and issuer/report titles keep their original wording — only the interface is translated.

## 0:50–1:25 — The six-step guided tour

Choose **Show me the controls**. Each step is a floating quote box with an arrow and an accent outline pointing at the real control; **Next** (or **Finish guide**) unlocks only after the highlighted action is done.

1. **Load the sample** — the highlighted **Load DEV sample (AAHK 2023)** loads 5 documents, 16 claims, 16 evidence records and 16 pending reviews. The quote box repositions to stay anchored to the sidebar control and does not cover it.
2. **Open Findings** — the guide switches to the Findings view itself; the tab is already selected and Next is ready immediately.
3. **Choose a replay date** — 2025-12-31 is the approved current replay, so the default is already a valid choice.
4. **Run the analysis** — **Run analysis** stays highlighted; four findings load with the English reason readable. Next stays locked until the real click.
5. **Open Evidence** — the Evidence tab is highlighted; Next unlocks only after the tab is clicked.
6. **Inspect a source record** — the first evidence record opens D005 page 6; Finish unlocks only after that click.

Finishing closes the tour and remembers that it has been seen. The same controls remain in the workspace; the tour fits a 390 px mobile viewport.

## 1:25–2:05 — Four findings, zero YES alerts

The pinned 31 December 2025 replay returns four findings in the approved fixture (`public/pilot/analysis_result_dev.json`):

- **R1** — allocation-status wording changed across 2023 → 2025 (`SUPPORTED / NO`); the total reported at 31 March 2025 is HK$7,850 million. This is an update, not a contradiction.
- **R2** — T2 Concourse allocation, 2023 Green Bond only: HK$6,051m → HK$6,177m (+126m, +2.1%); `SUPPORTED / NO`.
- **R3** — estimated annual energy savings stay at 45,000 MWh, while estimated avoided emissions change 17,500 → 17,100 tCO₂e/year (−400, −2.3%); `SUPPORTED / NO`. The claims do **not** establish a sole cause or measured performance.
- **R4** — the current claim pack has a 51/49 new-financing/refinancing split at 31 March 2023 and no later split alongside allocation claims through 31 March 2025: **`UNVERIFIED / NEEDS_REVIEW`**. This is a gap in the claim pack, not proof that the issuer’s report omitted the ratio.

There are **zero `YES` alerts** in the pilot. Missing data is not proof of greenwashing.

Click claim chip **C006** to jump to D003 page 10 and the highlighted HK$6,177 million figure; every finding opens its source page.

## 2:05–2:25 — Replay by date

- **01 September 2024** → only `F-R4-B001`; allocation claims are updated through 31 March 2024.
- **15 January 2023** → explicit empty findings state.
- **01 January 2025** (no pinned fixture or graph) → empty state with an explanatory message; no finding is invented.

## 2:25–2:50 — Human review, export and close

For R4, select **C011**, set the decision to **UNVERIFIED**, type the reason “No 51/49 ratio for 31 Mar 2025 in the claim pack; a later report is needed.” and click **Record human review**. The decision is append-only and kept separate from analysis inputs; Review queue goes from 16 to 15; R4 still shows `UNVERIFIED / NEEDS_REVIEW`.

Export the portable JSON record pack — evidence and review history travel together; the user’s real data is untouched. Closing notes: 4 findings, 0 YES alerts; missing data ≠ greenwashing; human review does not upgrade R4; DEV pilot, not certified gold; 3 languages, onboarding and the 6-step tour.

## Verified DEV counts

| Item | Count |
| --- | ---: |
| Documents | 5 |
| Claims | 16 |
| Evidence records | 16 |
| Document–bond links | 4 |
| Seeded reviews | 0 |
| Replay request dates | 3 |
| Pinned findings, replay 31/12/2025 | 4 (3 `SUPPORTED`/`NO`, 1 `UNVERIFIED`/`NEEDS_REVIEW`) |
| Findings, replay 01/09/2024 | 1 (`F-R4-B001`) |
| Findings, replay 15/01/2023 | 0 |
| Alerts `YES` in the pilot | 0 |
| Product QA | 29 checks on dev and built output; `applicationErrors: []` |
| Unit / graph / rule tests | 65 / 11 / 6 |

## What this demo is not

- Not a certified gold benchmark or a market-wide validation; one issuer, one bond, five documents, 16 claims.
- No greenwashing, fraud, breach or compliance conclusion; no investment, legal or financial advice. No `YES` alert is asserted.
- The demo does not show live SCNet report generation (a paid network call) or PDF-byte fetching in the reader; Product QA covers both separately.
- Not OCR, not live/scheduled ingestion, not server-side multi-user storage. State lives in the demo browser’s IndexedDB.
