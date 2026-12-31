# VeriGreen

**Live demo:** https://baseproduct.vercel.app/ · **Source:** https://github.com/mhan0505/VeriGreen

The live deployment runs the full product: first-run onboarding, three interface languages, source evidence, human review, the finding story/audit UI, portable record export, and the agent-led monitoring workspace. A configured server-side SCNet model plans a bounded cycle from the user's objective and workspace counts, then the app invokes source inventory, evidence checks and validated graph comparison tools; the graph service (`07_Analysis_Service`, local `http://127.0.0.1:8787` or hosted at `https://verigreen-analysis.vercel.app` via `VITE_ANALYSIS_URL`) adds generic structural rules G1–G8 on live user workspaces. The public production deployment has `SCNET_API_KEY` (server-side secret) and `VITE_ANALYSIS_URL=https://verigreen-analysis.vercel.app` configured, so agent planning, AI claim extraction, report generation and live scoped explanations work there, and findings come from the hosted live graph service (the validated pinned fixtures remain as fallback/replay assets). Workspace data and reviews stay in each visitor's browser (IndexedDB).

At first launch, VeriGreen asks whether this is your first time and offers a six-step interactive guide: load or choose sources, open the agent, set an objective, start a cycle, inspect findings and open source evidence. Each step points at the real control; **Next** unlocks after the highlighted action. On the last step the guide retargets from the evidence card to an **Open PDF reader** link that opens the same cited PDF page (`#page=N`), so a reviewer can read the original layout instead of only the extracted text. The box repositions when the layout changes and stays inside a 390 px viewport. Reopen it from **Quick guide** at any time.

Select any text in the PDF reader page, evidence quote, claim or finding and a small corner helper offers a **Explain selection** panel. It combines a 16-entry multilingual green-bond glossary (static, zero model calls) with an optional server-side `/api/explain` route: a deterministic gate refuses off-topic or unsafe questions before any model call, the model receives only the selected passage, page/title context, a bounded question and the last two helper turns (never the workspace), and its answer is post-checked. Helpers are reading aids only; they never change claim, review or finding status. Without `SCNET_API_KEY` the panel says **Glossary only - live AI explanation is not configured on this server** and stays at zero tokens. The header language selector supports English, Vietnamese and Traditional Chinese (Hong Kong); the browser remembers your choice, and finding reasons/next actions follow the interface language while source PDFs, quotes and user-entered records retain their original wording.

VeriGreen is an agent-led green bond monitoring workspace. The model planner chooses from a bounded tool catalog; the product validates tool output and leaves verification and review decisions with people.

## Current product

- Add issuers and bonds, retaining identity review status.
- Start without any sample package: add the issuer/bond identity and import your own PDF (25 MB / 250 pages maximum). The pinned AAHK pilot and five-document DEV package remain optional shortcuts for demonstrations.
- Extract page text in the browser, calculate SHA-256 and reject duplicate copies.
- Capture manual claims with an exact page quote, monitoring category, scope, claim basis and optional metrics.
- Extract candidate claims in bounded per-page batches with the SCNet model. Before a batch starts the dialog shows selected pages, cache hits, characters, estimated tokens/cost and a batch budget; each page is re-checked server-side (quote verbatim on the cited page) before saving. Extracted claims are labelled `AI-extracted`, stay review-pending, and carry optional extraction uncertainty plus model/prompt/run provenance. The model never assigns a verification decision.
- Reconcile each claim against its cited page (number, currency/unit, reporting period, bond scope) as non-mutating issues for human review.
- Run an agent-led monitoring cycle from a user objective. The server-side SCNet planner receives that objective, the selected replay date and record counts; it does not receive document text or source quotes. The planner returns a validated ordered tool plan, then the browser runs only the selected local evidence checks and graph provider (domain rules R1–R4 plus generic structural rules G1–G8 on live workspaces). A failed planner/provider creates no findings. A PDF without source-backed claims is explicitly routed to claim capture or bounded AI extraction; the agent never invents findings from a document alone. The UI reports each source separately (Agent planner, Graph engine, Evidence integrity, Findings source) and shows validated `engine` provenance; no generic "AI analysing" status is used.
- Inspect an activity log showing the plan, tool results and handoff. `human_handoff` routes uncertain results to the review queue and never records a decision for the user.
- Propose document–bond links with source evidence; these remain pending review.
- Record human claim review decisions and retain their history.
- Explain a selected passage (PDF reader, evidence quote, claim or finding) in the corner passage helper: static glossary first, then one scoped, post-checked explanation at most. It is a reading aid only and never mutates the workspace.
- Save metadata, extracted text and uploaded PDFs locally in IndexedDB (v3: workspaces, PDFs, extraction runs, extraction cache, report snapshots).
- Generate a Markdown report from selected findings and their source evidence; every factual statement is cited to document and page, reported facts/commitments/estimates/review opinions stay distinct, unreviewed claims stay pending, and the report snapshot retains input hash, model, prompt version and output time. The model output is post-checked for citations and prohibited conclusions before it is shown or saved.
- Export evidence records, a Markdown review report or a graph analysis input package.

The legacy AAHK pilot remains available with publication dates UNKNOWN in `public/pilot/workspace.json`. The separate dated DEV package has five documents, 16 claims, 16 evidence records, four links and zero reviews. Its publication dates support integration replay but are DEV assumptions, not certified gold dates. PDF text extraction does not perform OCR. Agent planning, automated extraction and report generation use user-initiated SCNet requests through `/api/agent-plan`, `/api/extract` and `/api/report`. Source discovery and scheduled monitoring are not connected; a user starts each cycle. A real workspace does not depend on either bundled package: add a bond, import the source PDF, capture or extract source-backed claims, then run the cycle.

The former synthetic property baseline remains in `src/lib/sentinel/` and `src/components/sentinel/`. The main route now uses `src/components/product/desk.tsx`.

## Development

Node 22.12+ or a recent Node 24 release is required by the installed Vite version.

```sh
npm install
npm run start:local
```

`npm run dev` runs the same development command in the foreground. `startup.sh` remains the Linux restart entry point. Build and validate with:

```sh
npm run typecheck
npm run test:product
npm run build
```

The pinned source package is included under `public/pilot/`, so running the product does not need Python. To regenerate that package from the original, hash-pinned workspace PDFs, install PyMuPDF in your Python environment and run `npm run prepare:pilot`. This script reads only the source manifest and PDFs, never annotations or adjudication.

`npm run qa:product` exercises pilot loading, DEV pack loading and restore, pinned Findings at all three replay dates (4/1/0, plus the no-fixture empty state), agent planning and tool handoff, claim-to-PDF navigation, claim capture, source quotation validation, review history, exports, local persistence, batch extraction planning/cache/budget, report generation and snapshots, real PDF upload and mobile layouts in isolated Playwright contexts. The guide checks cover the first-run prompt, EN/VI/ZH-HK language persistence and finding localization, six-step agent workflow, Next gating, tooltip placement/repositioning after sample load, Quick guide reopen and 390 px fit. Agent-cycle QA makes one bounded SCNet planning request when a local key is configured. Pass a preview URL as an argument to check the built output. Screenshots and detailed results are saved under `screenshots/`. If Playwright's bundled Chromium is not installed, set `PRODUCT_QA_CHANNEL=msedge` (or another installed Chromium channel) to run the same checks; `npx playwright install chromium` installs it. Expected offline-provider errors (`/analyze` connection refused, and a missing replay result file if a fixture is removed) are recorded separately and never count as application errors. On Windows, `npm run preview:restart` exits because it needs `/proc`: stop the old `vite preview` process and run `npm run preview` again. Product QA requests PDFs with `Accept-Encoding: identity` because the local built preview's Nitro static server brotli-compresses large PDFs slowly; the app itself never fetches PDF bytes during review.

The inherited Grok branding script at `https://grok.com/grok-app-builder/extensions.js` is currently rejected by the browser with `ERR_BLOCKED_BY_RESPONSE.NotSameOrigin` on local previews. The unfiltered baseline smoke check reports this resource error. Product QA records it separately and still fails on any application error; the branding integration remains intact.

## Model access

Claim extraction runs server-side in `src/routes/api/extract.ts`; the browser only receives claims that passed quote checks. The key is read from `SCNET_API_KEY`, falling back to `baseproduct/.grok/scnet.local.json` for local development. It is never sent to the client, so it must not be placed in `public/` or any `VITE_` variable.

Optional overrides: `SCNET_BASE_URL` (default `https://api.scnet.ai/api/llm/v1`) and `SCNET_EXTRACT_MODEL` (default `Qwen3.8-Flash`). Verify access with `node scripts/scnet-ping.mjs`.

Model choice is measured, not assumed: on the AAHK annual report page 6, `Qwen3.8-Flash` with thinking disabled returned usable JSON in ~4 s with ~350 completion tokens, while the same page with thinking on took ~79 s and ~7.5k tokens, and `DeepSeek-V4-Pro-0813` burned its whole token budget on reasoning and returned empty content. The route sends `enable_thinking: false` for `Qwen*` models; other models are used as-is.

Not every model id listed by the account is callable: on 21 Dec 2026, `GLM-5.4`, `GLM-5.3`, `GLM-5.3-Flash` and `Kimi-K3.1-Pro` returned 401 with a valid key while nine other ids returned 200. Treat a 401 for one model as "no entitlement", not "bad key", and do not retry it in a loop.

Extraction is a proposal step. The model returns no verification status, every quote is matched against the cited page (normalized whitespace), duplicates and bond-scoped claims without a linked bond are dropped, and the claim is stored with `extractionMethod: "LLM"` plus provenance (`extractionModel`, `extractionPromptVersion`, `extractionAt`, `extractionTokens`, optional `extractionUncertainty`, `extractionRunId`, `extractionBatchId`) for the reviewer to accept or reject. Hover the `AI-extracted` badge to see which model and prompt produced the claim.

Batch extraction is explicit and user-initiated. Each selected page is one bounded request (contract limits: 6 pages, 6,000 characters per page, 20,000 total); the dialog shows pages, cache hits, estimated tokens/cost and a budget before starting. The run stops before a call that would exceed the budget and stops on auth, rate-limit, timeout or missing-credit failures with an actionable message. A successful page result is cached under a key of page text hash + model + prompt version + rules version + schema version, so an identical page is replayed at zero cost and accepted claims are not duplicated; failed pages can be retried without repeating finished pages.

Run the whole pinned pilot with `node scripts/scnet-corpus-extract.mjs` (dev server running): it sends every page with text through `/api/extract`, summarizes accepted claims and rejection codes per document, and writes a run snapshot to `.grok/corpus-extract-run.json` (no keys, no gold labels).

Every extraction call from the UI is recorded in browser storage (IndexedDB v3 `runs` store): document and page hashes, source/revision, model, prompt/rules/schema versions, nullable graph version, HTTP status, final status and failure reason, kept/dropped counts, rejection codes, tokens, estimated cost, latency, batch ID and resulting claim IDs. The document reader shows runs under "Extraction runs on this document" and each extracted claim shows the run and batch that produced it. Report generation uses `POST /api/report` with the same server-side key and stores snapshots in the `reports` store.

The live deployment also mounts the corner passage helper for reading selected text. Its backend route `/api/explain` is implemented with the same server-side key resolution as extraction/report (GET reports availability; POST validates with zod, runs the deterministic scope gate, caches identical scoped requests for 30 minutes, rate-limits per IP using the platform `x-real-ip` or the right-most `x-forwarded-for` hop and calls one bounded SCNet completion with `enable_thinking: false` for Qwen). The public production deployment has the key configured, so GET reports `configured: true` and a scoped question can make one bounded model call. On a key-free deployment (or the QA no-key route simulation) GET returns `configured: false`, the helper shows only the static glossary and an explicit "not configured" state, and makes no POST request; the availability check has a 5-second timeout and degrades to glossary-only if it hangs. Selection text, questions and answers are never logged; only usage metadata is logged. The PDF reader's **Open PDF** and **Open PDF reader** links share one `pdfReaderHref(pdfUrl, page)` helper so the page anchor is always `${pdfUrl}#page=N`.

## Graph handoff

This repository ships the product and its validated `public/pilot/` fixtures. The bridge/graph source tree (`FinGraph_GreenBond_Data/`), the local graph runtime (`07_Analysis_Service/`) and the competition submission pack are maintained in the team workspace and attached to the submission.

The contract is in `src/lib/product/contracts.ts`. `AnalysisProvider.analyze(request, signal)` is implemented by the HTTP and file providers. `createAnalysisRequest()` provides product IDs and validated references. Historical replay excludes unknown and future publication dates, together with their claims/evidence/links. Human review decisions are excluded from all analysis inputs.

The Findings tab tries the configured graph HTTP provider first, with a three-second timeout, and then a replay-specific JSON file under `public/pilot/` only when the request exactly matches the pinned DEV pack at one of its three replay dates. Results pass `validateAnalysisResult()` against the replay-filtered workspace and the request ID is checked before display. An empty `findings` array is a valid empty result; missing or invalid providers show no generated findings. Human review actions use the same append-only `reviewClaim` history as the review queue. The optional `AnalysisResult.engine` block (provider name/version, graph size, generic-rule flag) is display-only provenance validated alongside the contract.

The local runtime `FinGraph_GreenBond_Data/07_Analysis_Service/` (FastAPI, `python -m uvicorn analysis_api:app --host 127.0.0.1 --port 8787`) exposes `GET /health` and `POST /analyze`; the identical engine also runs hosted at `https://verigreen-analysis.vercel.app` (`07_Analysis_Service/vercel_deploy/`, pure-stdlib Python functions). It runs `06_Graph/minhanh/build_graph.py`, domain rules R1–R4 (`run_rules.py`) and generic rules G1–G8 (`generic_rules.py`): G1 unit change, G2 scope change, G3 basis change, G4 missing evidence (defensive), G5 unknown publication date, G6 same-period value contradiction, G7 server-side quote verification, G8 commitment-vs-actual gap. Metrics are grouped by a normalised key so spelling variants of one metric join one temporal chain. Pinned replay requests (`requestId` starting `run-dev-replay-`) skip G1–G8 so the approved fixtures stay unchanged; live workspaces run both layers and return `engine: {name: "verigreen-graph", version: "1.2.0", genericApplied, graphNodes, graphEdges, quotesChecked, quotesMismatched, quotesUnchecked}`. `python test_service.py` checks pinned replay, DEV live, a synthetic live workspace, fuzzy metric joining, enum rejection, G7/G8, replay byte-identity and malformed-request rejection; `evaluation/run_evaluation.py` is a 41-case **hand-built evaluation suite** (41/41; synthetic cases plus a real-document MTR family — not an accuracy claim on real issuer data).

Pinned DEV results are produced from the same pack by `FinGraph_GreenBond_Data/06_Graph/minhanh/build_graph.py` (`sentinel-graph-v1`: 43 nodes, 80 edges, five `SAME_METRIC_NEXT` edges) and `.../baohan/run_rules.py` (R1–R4), then copied to `public/pilot/analysis_result_dev.json`, `analysis_result_dev_2024-09-01.json` and `analysis_result_dev_2023-01-15.json`. The 2025-12-31 replay returns four findings (`F-R1-B001`–`F-R4-B001`; R4 is `UNVERIFIED`/`NEEDS_REVIEW`, and no alert is `YES`), 2024-09-01 returns only `F-R4-B001`, and 2023-01-15 returns an empty list. These are approved DEV fixtures, not gold labels. `npm run test:product` validates each fixture against the replay workspace and guards drift between the bridge pack and the pinned public pack.

Evidence exports contain page text and source records, including review history. Original uploaded PDF bytes stay in the browser and are not included in JSON exports. Record-pack restore replaces the current metadata workspace and retains a local PDF only when its document ID and SHA-256 match the imported source; for documents without a pinned `pdfPath`, missing PDF bytes require re-uploading the original. Local changes are intended for one active browser tab.

## DEV sample

Use **Load DEV sample (AAHK 2023)** to load D001–D005 with 16 claims, 16 evidence records, four document–bond links and no seeded human reviews. It can safely upgrade an unchanged, empty-annotation legacy pilot. The static pinned PDF URLs keep the import compact and allow the pack JSON to be restored on another machine with the same product build. The legacy pilot button and `workspace.json` remain separate. The bridge's DEV publication dates are used for replay demonstrations and are not certified gold dates.

## Nhập/xuất record pack

**Export records** downloads workspace metadata, page text, evidence and review history as JSON. **Nhập gói hồ sơ (.json)** validates and restores that workspace. Uploaded PDF binary data is not part of a record pack; the UI warns when a restored document has no pinned PDF URL or local PDF bytes. Re-upload the source PDF when needed to inspect its original layout.

## Hợp đồng analysis (request/result)

Requests use `sentinel-analysis-v1`, include a validated replay-filtered workspace and omit human review history. Results require a nonempty request ID, valid statuses and alert decisions, unique finding/claim/evidence IDs, at least one known claim per finding, and evidence that belongs to at least one claim in that finding. A valid empty finding list remains empty. The product does not create findings or promote a status when a provider fails.

## Chạy replay 3 mốc

From `FinGraph_GreenBond_Data/05_Product_Bridge/`, run `python build_bridge.py`, `python build_bridge.py --as-of 2024-09-01` and `python build_bridge.py --as-of 2023-01-15`. They write the default request and the two date-suffixed requests and fail if the pinned document/claim counts drift (5/16, 4/9 and 2/2). Historical replay filters only on the recorded publication date; unknown dates remain excluded.

To rebuild the pinned graph and findings, run `python build_graph.py --request ../../05_Product_Bridge/analysis_request_dev.json --out graph_dev.json` (and the two replay requests) from `FinGraph_GreenBond_Data/06_Graph/minhanh/`, then `python run_rules.py --graph ../minhanh/graph_dev.json --out analysis_result_dev.json` (and the two replay graphs) from `.../baohan/`. `python test_build_graph.py` and `python test_run_rules.py` must print OK. Copy the three `analysis_result_dev*.json` files into `public/pilot/`.

Scope and team responsibilities, the evidence bridge and the competition submission pack (proposal, demo video, evidence chain, adjudication, QA) are maintained in the team workspace. The updated demo (live MTR workspace + pinned DEV replay) is described in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

## Tests and checks (31 Dec 2026)

- `npm run test:product` - 124/124 (report validator hardening adds citation multi-page, denial-list disclaimer, grounding-phrase and bullet-status regression tests); `npm run typecheck` - 0 errors; `npm run build` - pass.
- `npm run qa:product` - `ok: true` on dev (`:8080`), `applicationErrors: []` (expected offline `/analyze` refusals are recorded separately). The script carries 43 `checks.push` checkpoints; runs that reach the model-backed branches report 39-43 depending on live-key availability. New checks cover the guided monitoring cycle with graph consent, report generation with the validator repair round, step-6 retargeting to the PDF reader link, glossary answers at zero model calls, client-side off-topic refusal, one scoped model answer, no workspace mutation from the helper, no-key degradation, and 390 px helper fit. Screenshots are under `screenshots/`.
- `python test_service.py` in `FinGraph_GreenBond_Data/07_Analysis_Service` - all service tests pass; `python evaluation/run_evaluation.py` - 41/41 hand-built cases (41 cases: synthetic workspaces plus a real-document MTR family labelled from verified quotes; not real-data accuracy). `python test_build_graph.py` - 11/11; `python test_run_rules.py` - 6/6. The hosted engine at `https://verigreen-analysis.vercel.app/health` reports `verigreen-graph 1.2.2` with G1-G9.
