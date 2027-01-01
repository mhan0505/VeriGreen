# VeriGreen

[Demo](https://baseproduct.vercel.app/) · [English walkthrough](docs/DEMO_SCRIPT.md) · [Hướng dẫn tiếng Việt](docs/SCENARIO_WALKTHROUGH.md) · [Extraction contract](docs/FINGRAPH_EXTRACTION_CONTEXT_EN.md)

VeriGreen helps reviewers compare green bond disclosures across reporting periods, inspect the source pages and document follow-up questions. A separate **SLL & ESG** view compares sustainability-linked loan targets and issuer disclosures with dated events. Reviewers decide what the evidence supports. A machine alert alone cannot establish a breach, compliance or misconduct.

## Start a review

The [home page](https://baseproduct.vercel.app/) opens with the T2 Concourse example on a first visit. Ask “How much more did AAHK allocate to T2 from the 2023 green bond in 2025 compared with 2024?” and follow with “Source?”. Both page 10 citations can be checked before importing the example. A bare `2025` prompts you to choose a reporting year or stock code. A longer monitoring objective opens an editable draft.

With records in this browser, **Home** and **Overview** show pending reviews, reported changes, YES alerts, recent checks and the reminder schedule. A dash means no current comparison. **Resume workspace** reopens the active section and PDF page during a visit. After a fresh visit to Home, resume opens **Overview** for a saved portfolio or **SLL & ESG** for monitoring-only records. Reloading a section link such as `/?section=documents` reopens that section. Search text, drafts and PDF citations stay out of the URL.

**Overview** shows the next step for the selected bond and the most recent attached analysis for the whole workspace. **Bonds & Watchlist** distinguishes issuer documents from cited links to a bond. Filter **Documents** by type, publication dates, reporting period or text coverage. Tab totals retain the bond scope while search and filters narrow the list.

In **Evidence**, choose **Review this claim** beside C006 to compare the 2023 bond row with page 10. **Matched** means the quotation occurs in saved page text, which can include OCR. Check the original PDF before deciding what the quote supports. **Review queue** counts each claim once; a reviewed claim can still need evidence or have an open alert. Unsubmitted notes survive switching claims within this visit. The current format keeps legacy `OUTDATED` decisions and shows freshness as unknown; it has no separate replacement timeline.

Choose English, Tiếng Việt or 繁體中文（香港）. **Quick guide** reopens the first-run tour. The interface can change language while quotations keep their source wording. The home page links the T2 Concourse amounts to page 10 of each annual report. The illustration is cropped from [AAHK’s 2023/24 report, PDF p. 10](public/pilot/D004_AAHK_Report_2023_24.pdf#page=10).

| Start with | What to try |
| --- | --- |
| **Explore AAHK example** | In **Findings**, run the `2025-12-31` replay. Trace the T2 Concourse allocation to both reports, then inspect the open refinancing question. |
| **Open 3 PDFs** | Practise extracting claims from the separate PDF set. Its publication dates are unknown. Clear the replay date for document review. |
| **Add bond** | Enter the issuer and bond, import a PDF and capture a passage. Keep identity and proposed document links under review until the sources establish them. |
| **SLL & ESG** | Try the fictional case without a bond or model, or enter dated records for a legal entity. |
| **AAHK 2026** | Switch between 27 and 28 August. The [deterministic follow-up](docs/T2_UPDATE.md) parses both page-10 report texts and compares completion years 2025 and 2027. Both figures of HK$6,177 million refer to 31 March 2025. The case leaves the three replays unchanged. |

### From PDF to finding

1. **Read the source.** PDF.js extracts text in the browser. Imports are limited to 25 MB and 250 pages; the app checks SHA-256 for duplicates. Switch between **Page text** and **Original PDF** to check columns and footnotes. For scans, choose English, Vietnamese or Traditional Chinese. Inspect uncertain words, numbers and candidate rows before accepting text. [OCR](docs/OCR.md) runs locally and downloads runtime assets from a CDN by default.
2. **Capture evidence.** Select a contiguous quote and record scope, basis, period, raw value and unit. **Extract with AI** offers local page ranking by topic and figures, a page selection, cache hits, cost estimates and a budget. Accepted proposals retain extraction provenance and await review. Reconciliation flags possible value, currency, unit, period and scope issues without editing claims.
3. **Choose the analysis.** In **History**, check which documents were published by the cutoff. **Run analysis** works independently of the model planner. Alternatively, give the agent an objective in **Monitoring → Run options and schedule**. The planner chooses one permitted action at a time using aggregate results: inventory sources, check evidence, compare periods, search eligible saved pages, draft an unsent question or hand off. Tools cannot repeat within a cycle. With no eligible claims the app inventories sources locally and stops. Search hits are leads; only a validated graph comparison supplies findings.
4. **Review and follow up.** Inspect the rule, request, source, citations and available hashes in the finding audit trail. Compare the original machine proposal with the recorded human decision and effective alert. **Review queue** pairs a claim with its cited page and advances after saving. **Issuer questions** keeps each draft in this tab while you check citations. Export it before reloading or replacing the workspace. Nothing is sent to an issuer.
5. **Report.** **Evidence → Export report** creates local Markdown. **Report** starts at the analysis cutoff. Adjust the date and select claims within the bond and search filters. Each comparison needs a current analysis at that cutoff and all its cited claims and evidence. The app distinguishes excluded comparisons from a run with zero findings. For AI reports, the model ranks eligible source passages by ID. The app validates the selection, allows one retry and builds the highlights, citations and decision log from the records. Read the sources before sharing.

**Evidence and reports.** Ask [local evidence questions](docs/EVIDENCE_QA.md) about the selected claims and open the exact page behind each answer. The `report-v6` summary identifies the instrument and keeps machine proposals separate from human decisions. A decision starts blank and requires a reason. Pending findings have no human-effective status. When G9 uses the same observations as an allocation or estimate change, follow its reference to the original comparison; each rule keeps its decision history. **Print / Save PDF** uses the browser's print dialog for either report.

**Reporting.** In **Reports**, clear the selection and choose C005 and C006 after the 2025 replay. **Preview export** opens **Evidence export** with the same filters and cutoff. Removing either claim excludes the T2 comparison. The browser adds the selected decision history to the final document. Saved reports keep their original Markdown and preparation time across filter changes and workspace replacements. If a write fails, retry the save without another model request or download the unsaved copy before reloading.

**Audit trail.** Check the last 500 browser actions, current sources and reviewer decisions separately. **Evidence history** links to the cited pages and shows available OCR and extraction details. The current format lacks previous document versions and names for claim and finding reviewers. The action log has a separate JSON export. A missing action does not remove the decision from the workspace.

**Agent controls.** Up to five planner calls, 45 seconds of planning time and six steps including handoff. The desk labels reasons selected from a closed list by the model and reasons inferred locally. Within a single comparison it may retry a transient HTTP graph failure once with the same ID and deadline. Denial, rate limits and malformed results stop the call. Missing evidence stays open for review.

**Comparison history.** Monitoring shows the last successful comparison separately from a failed or declined attempt. Open a saved result to see its own cutoff and run time (HKT). Review decisions reflect current work. Saved analyses retain the request ID, source, cutoff, result and separate hashes of analysis input and reviews. Changes can make a snapshot stale; rerun before including its findings. Machine signal changes require matching input, cutoff and source, plus matching engine version and rule mode for live runs. A signal that disappears still needs human interpretation.

**Reminders.** Under **Run options and schedule**, inspect saved cycles and their steps or withdraw graph permission. Optional auto-run requires an open tab, a due schedule, consent and claims. Only a successful cycle with a comparison advances the schedule. Failure, a cycle without comparison or withdrawal of consent pauses auto-run. Use one active tab; scheduled model calls can consume quota.

### SLL & ESG

**Published through** starts at **today in Hong Kong**, independently of the bond replay date. The chosen date survives navigation within this tab. Only dated sources through that cutoff appear, including eligible bond claims. A later loan result stays out of the review, cross-checks and exports until its own publication date.

Monitoring JSON v2 stores the source identifier, entity confirmation and separate source retrieval and record times. A cache hit preserves the retrieval time. Older v1 records remain readable with missing times labelled as unknown. Import records a new local time and retains the original recording time when available. See [event provenance](docs/HKEX.md#review-and-storage).

- Record a facility, KPI, target, direction, unit and observation date. Add the measured result with its own source when available. The arithmetic distinguishes pending observation, missing result, within target and outside target. Check loan terms and assurance before making any pricing decision.
- Enter **HKEX ESG** disclosures manually or import monitoring JSON. **Refresh news** retrieves a limited set of English **HKMA press releases**. Optional refresh runs while the monitoring view is open and the tab is visible. Read the original and confirm the exact entity before saving an event. There is no automatic HKEX filing feed or complete historical news archive.
- [Search HKEX](docs/HKEX.md) checks up to five English regulatory announcements by stock code on demand. The app server receives code and cutoff; only the numeric search term goes to HKEX. Individual-only and undetermined decisions cannot be linked as company events. Check the named parties and confirm the legal entity before saving.
- Compare events and disclosures in either direction by normalized legal name and publication order. Ambiguous workspace names pause comparisons. Check project, entity and period yourself. A review covers the selected record and its current comparisons; changed evidence can reopen it. The fictional example keeps reviews temporary and separate.

## Data and services

The single-user workspace uses browser IndexedDB for records, uploaded PDFs, extraction runs/cache, analyses, agent cycles and reports. Monitoring entries and notes, reminder settings, preferences and the action log use local browser storage. There is no cross-device sync or closed-tab worker. Clearing browser data can remove the workspace.

| Action | Data sent |
| --- | --- |
| Agent planning (`/api/agent-plan`) | Objective, replay cutoff, inventory counts and aggregate tool observations, including comparison source. Keep sensitive text out of the objective. The planner receives no automatic page excerpts or review notes. |
| Graph comparison (`POST /analyze`) | After consent, the configured service can receive eligible metadata, identities, links, claims, evidence and cited page text. PDF bytes and human reviews are excluded. Exact DEV replays try the bundled result first. |
| Extraction (`/api/extract`) | Selected page text, document metadata and linked bond context. |
| **Explain selection** (`/api/explain`) | The glossary works locally. An optional model question uses the selection, document/page context, question and limited recent conversation. Scope checks apply; answers do not alter records. |
| Report generation (`/api/report`) | The app server receives selected claims, quotes, source metadata, reconciliation, relevant review notes and eligible comparisons. It sends the model only [numbered excerpts and their basis](src/lib/product/report-selection.ts). Saved reports retain the input hash, model, prompt/schema versions, time, usage and available analysis references. |
| News (`GET /api/signals`) | Fixed public [HKMA request](https://api.hkma.gov.hk/public/press-releases?lang=en&pagesize=100) without workspace data or search terms. Responses may be cached. |
| Background monitoring (`GET /api/monitor`) | Server-to-server only when configured: the app server fetches the monitoring service's health and recent events. The browser sends no workspace data or PDF. Without server configuration the route reports local mode and makes no request. |

**Alert centre.** Monitoring on Home includes an alert centre with an explicit viewing baseline. The baseline, lifecycle state (seen, in progress, resolved, reopened) and handling history are stored separately in this browser under `verigreen.monitoring-center.v1` (with the workspace storage prefix); they are not included in **Export records** — use **Export centre data** for a separate JSON copy. Priority order is deterministic: effective YES alert, needs human review, rule rank, evidence relevance, recency, then stable id; no model score is used. Unchecked assets are a coverage statement, not a finding. Source checks report failed, stale, never or ok; a failed or missing source is never shown as zero alerts. Background service status comes from `/api/monitor`: local-only by default (checks run only while this tab is open), or a separate `monitoring-service/` process outside this repository configured with `VERIGREEN_MONITOR_URL` and `VERIGREEN_MONITOR_TOKEN` (notifications stay off by default; a local outbox is written only after explicit approval).

**Recovery.** A blocked or timed-out read offers a retry after at most ten seconds for the workspace. Writes stay disabled until the workspace opens successfully. If analysis history is unavailable, the records remain readable and the history can be retried separately. Stored findings can only be attached to matching analysis inputs. A review-only change marks the result stale.

**Data import / export.** **Export records** includes the entire bond workspace, page text and review history. Keep original PDFs separately. When replacing existing records, inspect the retained, missing and removed PDF counts before confirming. Retention requires a matching document ID and SHA-256. **Export analysis input** creates a review-free graph request. The sidebar **Audit log** exports action metadata separately. In **SLL & ESG**, **Export JSON** includes local records through the cutoff, excluding bond claims, inbox and notes. Import adds records across dates and skips duplicates and conflicts. **Download review case** includes the selected record, comparisons and any matching review. Inspect exports before sharing.

**Storage & backup** checks each store and compares local PDFs with their recorded SHA-256. Linked PDFs stay remote. The last export request refers to matching workspace content. Confirm the downloaded copy yourself before clearing data. **System status** shows responses in the current page session with Hong Kong timestamps. Configuration and health checks are separate from actual operations. Opening the page does not run a model or comparison.

## Replays and evidence

The [DEV workspace](public/pilot/workspace.dev.json) is a curated integration example for Airport Authority Hong Kong's 2023 green bond. The [publication register](engine/05_Product_Bridge/verified_documents.csv) distinguishes direct releases from annual report package dates. A historical cutoff excludes later and undated documents and their related records. It filters sources; review decisions reflect current work.

| Replay cutoff | Bundled result for the exact DEV input |
| --- | --- |
| [2025-12-31](public/pilot/analysis_result_dev.json) | R1 allocation wording, R2 project allocation, R3 impact estimates, R4 financing split pending review |
| [2024-09-01](public/pilot/analysis_result_dev_2024-09-01.json) | R4 only |
| [2023-01-15](public/pilot/analysis_result_dev_2023-01-15.json) | Valid empty result |

The [desk](src/components/product/desk.tsx) checks the filtered input against the pinned workspace. An exact match tries the approved file, then HTTP if necessary. Other inputs use HTTP only. The [graph service](engine/07_Analysis_Service/README.md) runs domain rules R1–R4 and, outside pinned replay, generic checks G1–G9 for units, scope, basis, evidence, dates, values, quotes, commitments and period changes. The [request](src/lib/product/workspace.ts) and [result checks](src/lib/product/analysis.ts) use `sentinel-analysis-v1`. A failed provider produces no new findings. Check the result source and returned engine metadata for each run; [hosted health](https://verigreen-analysis.vercel.app/health) describes the service only.

**Evaluation scope.** The [hand-built evaluation](engine/07_Analysis_Service/evaluation/evaluation_report.md) and [single-report MTR checks](engine/07_Analysis_Service/evaluation/real_benchmark_report.md) are separate from the [field benchmark](engine/08_Field_Benchmark/README.md). The latter uses **118 quote rows and 65 self-authored comparisons across five PDFs from AAHK, MTR and CLP**. The numeric correction was developed on these same cases. Treat the rerun as a regression check. See the benchmark README for exact results, source hashes and reproduction modes. The engine version alone cannot identify the correction. These checks do not measure independent field accuracy, extraction quality or reviewer time saved.

**Hosted checks.** Run `python -B -S engine/08_Field_Benchmark/verify_graph.py` to compare the hosted rule fingerprint with the local file and submit two public, unpinned examples plus three DEV replays. The expected AAHK change is −400 tCO₂e/year. Both CLP facility comparisons go to review because the tables may use different bases. The hosted adapter uses standard Python JSON formatting and FastAPI uses compact UTF-8. The replay checks compare bytes within each format. See the [online check](docs/production-graph-20270101.json), [real SCNet measurements](docs/SCNET_PILOT_BASELINE.md) and [buyer and validation plan](docs/PILOT.md).

## Development

Use Node 22.12+ or a current Node 24 release. For standalone single-user use, set `VITE_AUTH_ENABLED=false` in each build and runtime environment (PowerShell: `$env:VITE_AUTH_ENABLED='false'`). No database is required in this mode.

```sh
export VITE_AUTH_ENABLED=false
npm install
npm run start:local
```

`npm run dev` runs in the foreground. `startup.sh` is the Linux restart entry point. The [bundled pilot](public/pilot/) needs no Python. Manual capture, review, the glossary and exact file replays need no model key.

- **Graph:** set `VITE_ANALYSIS_URL` before starting or building. The default is `http://127.0.0.1:8787`. For a local service, install `fastapi`, `uvicorn` and `httpx` in a Python 3.13 environment. From `engine/07_Analysis_Service/` run `python -m uvicorn analysis_api:app --host 127.0.0.1 --port 8787`. Check `GET /health` for the active version and rules.
- **Model:** set `SCNET_API_KEY` server-side only. Keep it out of client variables and public files. Optional overrides: `SCNET_BASE_URL`, `SCNET_EXTRACT_MODEL` and `SCNET_DAILY_CALL_BUDGET` (defaults to 120 calls per 24 hours per warm instance, including when missing or invalid). Instances can restart or scale out. Use a shared counter and provider spending limits before production use with private data. See [configuration](src/lib/product/scnet.server.ts) and [request limits](src/lib/product/server-guard.ts). `node scripts/scnet-ping.mjs` makes a real model request.
- **Monitoring service:** optional local-first process in `../monitoring-service/` (outside this repository; see its README). The app server reads `VERIGREEN_MONITOR_URL` (https, or http only on loopback) and `VERIGREEN_MONITOR_TOKEN`; nothing is accepted from the browser. Without them the app stays in local-only mode and checks run only while the tab stays open. Notifications stay off by default and are local-only unless explicitly approved. The scheduler runs only while its process is alive; no 24/7 availability is claimed.

### Checks

```sh
npm run typecheck
npm run test:product
npm run build
```

Run `npm run qa:product` against the development server. For the build, start `npm run preview` in another terminal and run `npm run qa:product -- http://127.0.0.1:8081/`. Linux also supports `npm run preview:restart`. Use `npx playwright install chromium` or set `PRODUCT_QA_CHANNEL` to an installed Chromium channel. [Browser QA](scripts/product-qa.mjs) writes screenshots and `product-flow-qa.json` or `product-built-qa.json` under `screenshots/`. Configured model checks can use quota. Consult each run's output for coverage, skipped branches and application errors.

| Working directory | Commands |
| --- | --- |
| `engine/06_Graph/minhanh/` | `python test_build_graph.py` |
| `engine/06_Graph/baohan/` | `python test_run_rules.py` |
| `engine/07_Analysis_Service/` | `python test_service.py`, `python test_numeric_rules.py`, `python evaluation/run_evaluation.py` |
| `engine/08_Field_Benchmark/` | `python -B -S test_benchmark.py -v`, `python -B -S benchmark.py --strict` (transcriptions only; [PDF mode](engine/08_Field_Benchmark/README.md) requires the originals) |

**Fixture provenance.** [Bridge inputs](engine/05_Product_Bridge/) are included. To rebuild the default graph from the builder directory, run `python build_graph.py --request ../../05_Product_Bridge/analysis_request_dev.json --out graph_dev.json`. From the rules directory run `python run_rules.py --graph ../minhanh/graph_dev.json --out analysis_result_dev.json`. Repeat with the dated requests and matching filenames; compare results with `public/pilot/` before replacing fixtures.

Regenerating source packages requires the original source collection outside this clone: `npm run prepare:pilot` (PyMuPDF), `python build_bridge.py` in the source bridge directory (also with `--as-of 2024-09-01` and `--as-of 2023-01-15`), then `npm run prepare:dev-pack`. The separate `python evaluation/run_real_benchmark.py` in the service directory also needs the original MTR report in the expected source layout.
