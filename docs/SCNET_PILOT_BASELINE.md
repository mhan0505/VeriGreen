# SCNet pilot: extraction and tool selection

This is a small internal regression baseline for VeriGreen. It asks two questions: which selected figures survive the production extraction route with the expected fields, and which tools does the production planner select as observations arrive?

## Production rerun · 1 January 2027, 07:31–07:32 UTC

The [updated production run](scnet-pilot-2027-01-01T07-31-20-948Z.json) matched **13/13** targets on value, phrase, scope, basis, event type and unit, up from **3/13** under the original prompt and rules. The same 13 targets informed the changes. This is a regression check on familiar pages from one issuer. No independent field accuracy or time saving can be inferred.

All 15 calls returned HTTP 200 with `Qwen3.8-Flash`: six page extractions (`extraction-v2.1`, `rules-v2`, `green-bond-v2`) and nine planner calls. The cover produced zero accepted claims. All 32 accepted quotations could be located on the cited page; the route rejected one proposed quotation on D003 p. 6. We did not grade the meaning of every additional proposal.

All four tool sequences matched the predeclared paths in both production runs. Final stop codes differed in two cases: follow-up changed from `review` to `complete`, and source search from `complete` to `review`. Both paths ended in a human handoff. Stop code consistency was outside the sequence score. Comparison used saved AAHK results; the separate MTR walkthrough exercised a live comparison. The deployment alias pointed to `baseproduct-plhsx9fz9-mhans-projects-19409956.vercel.app` during the rerun. `localHead` identifies the local parent commit before the pending edits were committed.

## Local extraction rerun · 1 January 2027, 07:24–07:25 UTC

The updated local app returned **13 of 13 structured matches** on the same five content pages, up from 3 in the production baseline. It recovered four previously missing impact figures: annual energy savings and avoided emissions for T2 Concourse in 2023/24 and AsiaWorld-Expo Phase 2 in 2024/25. All three previous structured matches were retained. [Sanitized local run record](scnet-pilot-2027-01-01T07-24-07-628Z.json)

| Frozen check | Production baseline | Updated local app |
| --- | ---: | ---: |
| Matching numeric value and source phrase | 9/13 | 13/13 |
| Also matching scope, basis, event type and unit | 3/13 | 13/13 |
| Accepted quotes located on the cited page | 24/24 | 32/32 |
| Rejected for quote absent from page | 1 | 1 |
| Accepted claims on the cover | 0 | 0 |

All six serial POSTs to `http://localhost:8080/api/extract` returned HTTP 200 with `Qwen3.8-Flash`, `extraction-v2.1`, `rules-v2` and `green-bond-v2`. No retries or skipped pages. The quote check still rejected one proposal on D003 p. 6. Planner decisions were outside the local rerun.

**Interpretation:** The changes were informed by the baseline misses on these same pages. This is a single regression run with a different app host. It cannot separate the effects of the prompt, validation and model variability. The check scores 13 selected targets; the 32 accepted quotations include additional proposals whose meaning and fields were not exhaustively assessed. It gives no estimate of precision, overall recall or performance on unseen issuers. The local result does not establish a production improvement.

## Production baseline · 1 January 2027, 07:16–07:18 UTC

**9 of 13 targets** had a matching numeric value and required source phrase. **3 of 13** also matched all four structured fields. **4 of 4 planner cases** followed the expected sequence, including the final handoff. [Sanitized run record](scnet-pilot-2027-01-01T07-16-51-786Z.json)

All 15 sequential production requests returned HTTP 200 and reported `Qwen3.8-Flash`. Six were single-page extractions and nine were planner decisions. No cases were skipped or retried. The extraction responses reported prompt `extraction-v2`, rules `rules-v1` and schema `green-bond-v2`.

| PDF page | Accepted proposals | Value + phrase | Structured match | Observations |
| --- | ---: | ---: | ---: | --- |
| D005 p. 6 | 10 | 2/2 | 2/2 | Both financing shares matched. |
| D003 p. 6 | 6 | 2/2 | 0/2 | Both category amounts missed the unit check. The route also rejected one quote absent from the page. |
| D004 p. 10 | 2 | 1/3 | 0/3 | T2 allocation missed scope and unit. No matching energy or emissions values. |
| D003 p. 10 | 5 | 3/3 | 1/3 | T2 savings matched. Allocation missed scope; emissions missed unit. |
| D003 p. 11 | 1 | 1/3 | 0/3 | AsiaWorld-Expo allocation missed scope and unit. No matching energy or emissions values. |
| D003 p. 1 | 0 | — | — | Cover abstention passed. |

All 24 accepted quotes could be located on their cited pages. Among the nine targets with a matching value and phrase, five missed the unit test and three missed the scope test, including two that missed both. The record retains mismatch categories only, so it cannot distinguish an incorrect unit from an unrecognized spelling. In particular, both T2 allocation figures were found, but neither passed the project scope check. The 2023/24 T2 emissions estimate was missing under the numeric criterion. A reviewer would need to check these inputs before relying on a comparison of the extracted records.

| Objective and cutoff | Expected and observed model choices | Observations returned to planner | Stop |
| --- | --- | --- | --- |
| Evidence only, 2025-12-31 | `evidence_check` → `human_handoff` | 0 review issues | `complete` |
| Compare, draft if needed, 2025-12-31 | `temporal_compare` → `draft_followup` → `human_handoff` | 4 saved findings; 1 needed review and was draftable; 1 unsent question | `review` |
| Same objective, 2023-01-15 | `temporal_compare` → `human_handoff` | 0 saved findings; 0 draftable | `complete` |
| Find refinancing pages, 2025-12-31 | `source_search` → `human_handoff` | 12 candidate pages out of 96 searched | `complete` |

## Extraction changes tested locally

Prompt `extraction-v2.1` asks for separate allocation and impact figures, distinguishes a named project's figures from a bond's totals and category breakdown, and tells the model to preserve the currency, scale and rate. It covers estimates under a heading, including bulleted impacts. The model still proposes scope and basis; these fields require review.

In `rules-v2`, the existing schema, page, quote, bond-link and numeric checks run before currency processing. For a plain number in a quoted amount such as “EUR 25 million”, the validator can complete a missing currency or scale from that same amount. It rejects recognized conflicting currencies or scales as `UNIT_CONFLICT`. It does not rescale the number or draw a unit from another page or header. The check covers selected currency symbols and codes with English scale words. Repeated values, multiple scaled amounts, unsupported forms and units outside that pattern can still require reconciliation. The frozen evaluator groups new rejection codes under `OTHER`.

The extraction route already reads both version constants for metadata and results. The new pair changes cache keys while preserving the response shape, the `extraction-v2` prompt family and the `green-bond-v2` schema.

## What was fixed before the baseline

The [evaluation script](../scripts/scnet-pilot-eval.mjs) defines the pages, numeric values, required source phrases, field checks, objectives, expected actions and request caps. Its original preflight SHA-256 was `d4bf972b3b0cc228fa0c8e41e96a38ee71c1b5fe7bdf385ecb390b5dd6644e99` (UTF-8, LF). The baseline feedback cycle and validation code came from a clean copy of `9783f692412e76ff824916e0378264f38d3d9988`. The public endpoint responses do not establish which Git revision was deployed.

Before adding the localhost option, we hashed the original source block from `const norm =` through the end of `score`, including the input definitions and scoring logic. The script now checks this SHA-256 (`4688dca0e1fdadca41e41b4beb922292073da78837913b3426697a92be79d5b2`) before sending requests. The full script digest changes with the new runner options.

### Extraction

Each POST to `https://baseproduct.vercel.app/api/extract` includes one full page from the [public DEV workspace](../public/pilot/workspace.dev.json), document metadata and the linked bond's ID and name. Targets stay local. Page numbers are one-based PDF positions, which can differ from printed numbers. The document IDs below link to Airport Authority Hong Kong's bundled *Sustainable Finance Transactions Annual Reports*.

| Source | Prespecified targets |
| --- | --- |
| [D005, 2022/23, p. 6](../public/pilot/D005_AAHK_Report_2022_23.pdf#page=6) | Refinancing 49%; new financing 51% |
| [D003, 2024/25, p. 6](../public/pilot/D003_AAHK_Report_2024_25.pdf#page=6) | Green Buildings HK$6,550 million; Clean Transportation HK$1,130 million |
| [D004, 2023/24, p. 10](../public/pilot/D004_AAHK_Report_2023_24.pdf#page=10) | T2 Concourse: 2023 bond allocation HK$6,051 million; estimated annual savings 45,000 MWh; estimated annual avoided emissions 17,500 tCO₂e |
| [D003, 2024/25, p. 10](../public/pilot/D003_AAHK_Report_2024_25.pdf#page=10) | T2 Concourse: HK$6,177 million; 45,000 MWh; 17,100 tCO₂e, same definitions |
| [D003, 2024/25, p. 11](../public/pilot/D003_AAHK_Report_2024_25.pdf#page=11) | AsiaWorld-Expo Phase 2: HK$373 million; 5,267 MWh; 2,001 tCO₂e, same definitions |
| [D003, 2024/25, p. 1](../public/pilot/D003_AAHK_Report_2024_25.pdf#page=1) | Cover: zero accepted proposals; scored separately |

As a separate local provenance check, the three PDF files matched the SHA-256 values in the DEV workspace. For each of the six pages, PyMuPDF 1.26.4 `get_text()` matched the stored text after collapsing whitespace. The live run uses that stored text and requires no PDF parser.

Only accepted proposals are scored. A grounded quote must be at least 12 characters and contiguous on the requested page after Unicode NFKC and whitespace normalization. A **value with source phrase** requires one matching positive magnitude in `valueRaw` and the prescribed phrase in that same quote. The parser allows grouping commas, trailing decimal zeros and selected unit spellings. Combined values, alternate scales and shorter quotes can miss this check. Each target counts once.

A **structured match** also requires the expected `scope`, `basis`, `eventType` and a recognized separate `unit` on that proposal. Shares and category allocations use `BOND`; the three project figures use `PROJECT`. Allocations and shares use `REPORTED_ACTUAL` and `PROCEEDS_ALLOCATION`; energy and emissions use `ESTIMATE` and `REPORTING_EVIDENCE`. The unit patterns allow MWh and tonnes of CO₂e with or without an annual suffix. This is a strict field convention. Some other representations may be reasonable. The test does not score dates, metric names, claim prose, project naming or the correctness of every extra proposal.

In the JSON, `value_absent` means no grounded proposal parsed to the target magnitude. `anchor_absent` means the magnitude was found without the required phrase. `mismatch:` lists the differing fields of the closest anchored proposal. `match` passes both checks. A failed or skipped request leaves its page unscored. The cover check concerns accepted proposals only; the model may also have proposed items that the route rejected.

### Planner

The script runs the app's [feedback cycle](../src/lib/product/agent-cycle.ts) with one production `POST /api/agent-plan` per decision. Each request carries a fixed English objective, cutoff, inventory counts and observations from completed tools. The evidence and search tools run locally on the public workspace. Comparison uses the validated [late](../public/pilot/analysis_result_dev.json) and [early](../public/pilot/analysis_result_dev_2023-01-15.json) saved graph results. The app derives eligibility for a draft from cited claims and evidence. No graph service call or issuer communication occurs. The planner uses the existing DEV claims independently of this run's extraction proposals.

Each case requires the exact ordered sequence including a model-selected `human_handoff` and a successful cycle. There is no credit for an automatic handoff after an error. Stop reason codes are recorded separately. Each case has at most as many decisions as its expected sequence; an extra request would trigger `evaluation_cap`. This measures whether the planner chooses a short permitted path. The tool descriptions and system prompt already guide it toward these paths, and the available actions change after each observation. The two comparison cases also differ in inventory and date, so their outcomes cannot isolate the effect of feedback alone.

## Reproduce or compare a later version

Use Node 24 (baseline: 24.8.0) and the project's locked dependencies. To reuse the baseline feedback cycle, copy the evaluation script into `scripts/` in a clean checkout of `9783f69`. The live production host can change over time. `localHead` identifies only the local checkout in production mode. Local extraction mode instead records a digest of the local `extraction.ts` file; confirm the versions returned by the running server in the JSON.

```sh
# Offline: verify fixture hashes, page anchors, budget and replay compatibility; print the criteria.
node --use-system-ca --experimental-strip-types scripts/scnet-pilot-eval.mjs

# Local app already running with SCNet configured: six paid extraction calls, no planner calls.
node --experimental-strip-types scripts/scnet-pilot-eval.mjs --local-extraction

# Live: consumes production quota and writes a new timestamped JSON file under docs/.
node --use-system-ca --experimental-strip-types scripts/scnet-pilot-eval.mjs --live
```

The script pins SHA-256 over parsed, reserialized pilot JSON and limits requests to the fixed production host or `http://localhost:8080`. It sends at most six extraction and nine planner requests in series, with a 1.8-second gap after each response. There are no retries. A direct or recognized wrapped HTTP 429 halts the run; leave remaining cases skipped and respect the service's cooldown. Transport failures and access, credit or service availability errors can also halt the run. The output keeps identifiers, versions, statuses, counts, classifications and action traces. It omits page text, raw completions, error bodies, claims and draft content.

Compare like-for-like cases, including missing responses and version changes. These pages come from a single familiar issuer and overlap with development examples. The checks use self-selected expectations, one pass per case and a partial set of fields. They cannot establish field accuracy, generalization to new issuers, reviewer time savings, or the quality of graph findings or drafted questions.
