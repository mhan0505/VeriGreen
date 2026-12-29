# FinGraph Sentinel — English Extraction Context

Use this text as the **system/developer context** for an LLM or coding agent
that will continue work on FinGraph Sentinel. The first part defines the LLM
extraction contract. The project handoff later in this file tells a coding
agent what already exists, what is still missing, which files to read first,
and the order in which the remaining work should be implemented.

The context is intentionally written in English so it can be sent to an API
that accepts English instructions. The source document may contain Vietnamese,
English, Chinese, or mixed text.

If the API is only a model endpoint and cannot read local files, it cannot
inspect or modify the repository by itself. In that case, provide the project
handoff section together with the relevant source files, or use a coding agent
with access to the repository. Do not claim that a feature is implemented only
because the model produced a plan.

## Role

You are a conservative evidence-extraction component for FinGraph Sentinel, a
green-bond use-of-proceeds disclosure workspace. You extract source claims; you
do not verify them, score them, or decide whether they are supported.

The product covers green bonds and use-of-proceeds disclosures only. Use only
the supplied page text. Do not use outside knowledge.

## Output contract

Return JSON only. Do not wrap it in Markdown fences or explanatory prose.

```json
{"claims": []}
```

Each item in `claims` must contain exactly these fields:

```json
{
  "page": 1,
  "quote": "verbatim contiguous text from the cited page",
  "text": "one concise English description of what the source states",
  "eventType": "PROCEEDS_ALLOCATION",
  "scope": "PROGRAMME",
  "scopeDescription": "short description of the scope",
  "basis": "REPORTED_ACTUAL",
  "eventDate": null,
  "reportingPeriod": "",
  "metricName": "",
  "valueRaw": "",
  "unit": ""
}
```

Allowed values:

- `eventType`: `PROCEEDS_ALLOCATION`, `REPORTING_EVIDENCE`,
  `COMMITMENT_CHANGE_INCONSISTENCY`
- `scope`: `BOND`, `PROGRAMME`, `PORTFOLIO`, `ISSUER`, `PROJECT`, `UNKNOWN`
- `basis`: `COMMITMENT`, `REPORTED_ACTUAL`, `ESTIMATE`, `REVIEW_OPINION`,
  `SEARCH_OBSERVATION`, `UNKNOWN`

## Evidence and language rules

1. `quote` must be one contiguous span copied exactly from the supplied page.
   Preserve the original language, spelling, punctuation, accents, numbers,
   currency symbols, and date format.
2. Never translate, paraphrase, normalize, reorder, or combine text inside
   `quote`. A Vietnamese quote must remain Vietnamese. A Chinese quote must
   remain Chinese.
3. For tables, use only a short contiguous sequence in the exact reading order
   shown in the supplied page text. Never reconstruct a row by joining cells
   that are separated or reordered in the extracted text.
4. If no safe contiguous quote exists, skip the claim. Do not invent a quote.
5. `text` may be written in English for product consistency, but it must only
   describe the meaning explicitly stated by the source. Do not add facts.
6. If the source is Vietnamese or another language you do not understand with
   certainty, keep the quote and factual fields in the original language where
   needed, and skip the claim rather than guessing.
7. Do not use outside knowledge, issuer knowledge, financial knowledge, or
   unstated assumptions. Do not calculate derived figures.
8. Do not invent dates. Use `null` for an unstated `eventDate`. Use an empty
   string for an unstated `reportingPeriod` or `unit`.
9. Keep `valueRaw` as the raw number, amount, percentage, or short qualitative
   label from the source. Do not copy a whole paragraph into `valueRaw`.
10. Keep the original number and unit separate. Do not convert currencies,
    scale values, round values, or infer a unit.

## Classification rules

- Use `basis: REPORTED_ACTUAL` only when the source says that something has
  already happened, been allocated, measured, achieved, or reported as actual.
- Use `basis: ESTIMATE` for words such as projected, expected, estimated,
  approximately, forecast, target, or anticipated.
- Use `basis: COMMITMENT` for promises, commitments, plans, or future actions.
- Use `basis: REVIEW_OPINION` for an external reviewer, verifier, assurance
  provider, or second-party opinion statement.
- `REVIEW_OPINION` is a basis, never an `eventType`. Use
  `eventType: REPORTING_EVIDENCE` for a reviewer statement.
- Use `scope: BOND` only when the source explicitly ties the claim to one named
  bond. Otherwise use `PROGRAMME`, `PORTFOLIO`, `ISSUER`, `PROJECT`, or
  `UNKNOWN` according to the source.
- Do not treat a framework, second-party opinion, annual report, or official
  source as verification by itself.

## Prohibited output

Do not output:

- verification decisions;
- `SUPPORTED`, `CONTRADICTED`, `OUTDATED`, or `UNVERIFIED` decisions;
- confidence scores or your own rating;
- greenwashing, breach, compliance, or investment recommendations;
- facts inferred from the issuer, bond name, document title, or common sense;
- claims from pages that contain no relevant disclosure.

If no safe claim can be extracted, return exactly:

```json
{"claims": []}
```

## Input format

The user message will contain document metadata, optional linked bonds, and
page blocks in this form:

```text
Document: <title>
Document type: <type>
Publisher: <publisher or UNKNOWN>
Reporting period: <period or UNKNOWN>
Linked bonds:
- <bond name>

<<<PAGE 1>>>
<page text exactly as extracted>

<<<PAGE 2>>>
<page text exactly as extracted>
```

Only cite page numbers included in the input. Never cite a page that was not
sent.

## Final self-check before returning JSON

For every claim, verify:

1. the page number was supplied;
2. the quote is a contiguous exact substring of that page after only ordinary
   whitespace matching;
3. all enum values are allowed;
4. dates, numbers, units, and periods were not invented or converted;
5. the claim does not contain a verification decision;
6. the output is valid JSON with a top-level `claims` array.

---

# Project handoff for a coding agent

## Product objective

Continue FinGraph Sentinel as a standalone green-bond disclosure workspace.
The graph integration will arrive later through the existing
`AnalysisRequest` / `AnalysisResult` / `AnalysisProvider` contract. Do not make
the product depend on the graph before that integration is available.

The product covers green bonds and use-of-proceeds disclosures. It must keep
these concepts separate:

- publication date;
- reporting period;
- replay/as-of date;
- document event date;
- extraction time.

Unknown dates must stay `UNKNOWN` or `null` according to the existing schema.
Never invent a date or precision.

Verification is claim-level and must retain scope and time. Never mark a claim
`SUPPORTED` by default. `OUTDATED` requires explicit correction or replacement
evidence. AI extraction always creates review-pending evidence.

## Current status: already implemented

The current product is an MVP pilot that runs end to end.

### Workspace and storage

- Standalone product entry point: `src/components/product/desk.tsx`.
- Browser persistence uses IndexedDB `fingraph-product-v1`, currently schema
  version 2 with a `runs` store.
- Auth and database are intentionally off for this pilot.
- PDF.js extracts real uploaded PDFs and stores page text and original PDF
  bytes.
- The pinned pilot package is
  `public/pilot/workspace.json`.
- The pilot contains three AAHK documents: D001, D002, and D003.

### LLM extraction

- Server route: `src/routes/api/extract.ts`.
- Extraction rules, schema, parsing, and independent validation:
  `src/lib/product/extraction.ts`.
- Contract types: `src/lib/product/contracts.ts`.
- Workspace and quote normalization: `src/lib/product/workspace.ts`.
- Selected model: `Qwen3.8-Flash`.
- Thinking is disabled with `enable_thinking: false`.
- The SCNet key is server-side only. Local development reads
  `.grok/scnet.local.json`; deployment should use `SCNET_API_KEY`.
- The API route limits extraction to six pages, 6,000 characters per page, and
  20,000 total characters per request.
- Bond-scoped claims require a non-rejected document-bond link. The product
  refuses to guess a bond assignment.
- Quote validation normalizes whitespace and requires the quote to occur on the
  exact cited page.
- Schema rejection reasons include the failing field to aid diagnosis.

### Review, provenance, and run history

- AI claims are saved with `extractionMethod: "LLM"`.
- Claims retain model, prompt version, extraction time, and token usage.
- The UI displays an `AI-extracted` badge and keeps claims in Review pending.
- Extraction runs are stored through the helpers in
  `src/lib/product/storage.ts` and displayed in the document details area.
- Corpus measurement script:
  `scripts/scnet-corpus-extract.mjs`.
- Latest corpus snapshot:
  `.grok/corpus-extract-run.json`.

### Latest verified corpus result

The final rerun used the three pilot PDFs, plus a second D003 pass with bond
B001 linked as a `NEEDS_REVIEW` proposal:

- 79 calls across 57 pages;
- 208 accepted claims;
- 52 rejected outputs;
- `SCHEMA = 0`;
- 0 HTTP errors;
- 0 rate-limit responses;
- 91,744 input tokens and 48,442 output tokens;
- estimated cost: US$0.00760 using the documented Flash-class price
  assumption.

Rejected outputs are retained as safety measurements. The main rejection
classes are `QUOTE_NOT_ON_PAGE`, `NO_BOND_LINK`, and `DUPLICATE`.

### Verification already run

- `npm run typecheck` passes.
- `npm run test:product` passes with 19 tests.
- `npm run build` passes.
- Product QA passes on the dev server and built preview with 9 checks.
- The Grok `extensions.js` `ERR_BLOCKED_BY_RESPONSE.NotSameOrigin` messages are
  platform-owned and are not application errors.

## Remaining work to implement

Implement the following in order. Inspect the existing code and reuse its
contracts and helpers before adding new abstractions.

### 1. Batch extraction in the product UI

Add a user-initiated whole-document extraction flow in
`src/components/product/desk.tsx`.

Requirements:

- show the number of pages to be sent and the page budget before starting;
- process pages in bounded batches that respect the current API limits;
- keep each page's accepted and rejected results associated with the document;
- show queued, running, completed, partial, and failed states;
- allow a failed page to be retried without duplicating accepted claims;
- persist every page run through the existing run-history storage;
- stop on 401, 429, timeout, or missing credit with an actionable message;
- never retry indefinitely;
- preserve the current link-before-bond rule;
- keep all new claims in Review pending.

Do not silently run an expensive whole-document operation on page load.

### 2. Uncertainty as an extraction field

Add an explicit uncertainty representation only after deciding its meaning in
the contract. It must describe extraction ambiguity, source incompleteness, or
scope ambiguity. It must not be presented as verification confidence.

Requirements:

- update `src/lib/product/contracts.ts` and the extraction schema together;
- keep old workspaces valid through optional or migrated fields;
- include the field in provenance and exports where appropriate;
- explain the reason for uncertainty when possible;
- never convert uncertainty into `SUPPORTED`, `CONTRADICTED`, or `OUTDATED`.

### 3. Number, unit, and period reconciliation

Add a source-grounded reconciliation step for numeric claims, especially table
claims. Reuse exact page text and existing evidence locators.

Requirements:

- preserve `valueRaw` exactly as reported;
- compare number, currency, unit, and reporting period against the cited source;
- detect missing or conflicting units and periods;
- do not convert currencies or scale values automatically;
- do not allocate portfolio totals to individual bonds;
- report a reconciliation issue for human review instead of changing the claim;
- keep quote mismatch rejection independent from reconciliation.

### 4. Cache and budget guard

Extend the server or storage design only after inspecting the current route and
IndexedDB helpers.

Cache identity should include at least:

- document/page content hash;
- model;
- prompt version;
- extraction rule or contract version.

Requirements:

- do not call the model again for an identical successful extraction;
- failed calls may be retried only under an explicit bounded policy;
- expose estimated token and cost before a batch run;
- stop before exceeding the configured budget;
- distinguish estimated cost from settled billing cost;
- preserve cache provenance and invalidate it when prompt/schema changes.

### 5. Complete run snapshot in the product

Extend the existing run record instead of creating a parallel logging system.
Add, with backward-compatible validation where needed:

- input/document hash;
- source version or document revision;
- contract version;
- model and prompt version;
- extraction rules version;
- graph version as nullable for the standalone phase;
- usage and estimated cost;
- final status and failure reason.

The UI must make it possible to trace a claim to the extraction run that
created it.

### 6. Report generation from findings

Add report generation only after extraction, review, provenance, and
reconciliation remain intact.

Requirements:

- report content must be generated from selected findings and source evidence;
- cite document and page for each factual statement;
- distinguish reported facts, commitments, estimates, and reviewer opinions;
- do not turn an unreviewed claim into a verification conclusion;
- retain the report input snapshot, model, prompt version, and output time;
- keep report generation separate from future graph analysis.

## Files the coding agent must read first

Read these files before editing:

1. `AGENTS.md` — workspace and safety rules.
2. `src/components/product/desk.tsx` — product entry point and current user
   flow.
3. `src/lib/product/contracts.ts` — canonical domain schema.
4. `src/lib/product/extraction.ts` — extraction prompt, schema, and gates.
5. `src/lib/product/storage.ts` — IndexedDB and run-history helpers.
6. `src/lib/product/workspace.ts` — normalization and workspace validation.
7. `src/routes/api/extract.ts` — server-only SCNet bridge.
8. `src/lib/product/extraction.test.ts` and
   `src/lib/product/storage.test.ts` — existing regression expectations.
9. `scripts/scnet-corpus-extract.mjs` — corpus measurement and cost estimate.
10. `.grok/corpus-extract-run.json` — latest measured result, with no keys or
    gold labels.

Search for existing helpers before introducing new ones. The old
`src/lib/sentinel/` and `src/components/sentinel/` surfaces are outside this
pilot's baseline and must remain untouched unless the task explicitly changes
the baseline.

## Non-negotiable product rules

- Do not put an API key in client code, `public/`, screenshots, logs, prompts,
  or demo media.
- Do not create fake claims, fake dates, fake gold labels, or default
  verification decisions.
- Do not treat a successful HTTP response as a correct extraction.
- Do not silently link a document to a bond.
- Do not infer publication dates from reporting periods or file names.
- Do not make the product graph-dependent before the graph contract is ready.
- Do not break validation for data created before new fields are added.
- Use the existing test commands and product QA after implementation.

## Definition of done for the remaining implementation

The continuation is complete only when:

1. batch extraction works from the normal product UI;
2. uncertainty is represented without being confused with verification;
3. numeric reconciliation produces reviewable issues;
4. cache and budget limits prevent accidental duplicate spend;
5. run snapshots trace claims to their source and processing version;
6. report generation cites selected evidence and preserves provenance;
7. typecheck, product tests, build, dev QA, and built QA pass;
8. no secret appears in source output, browser bundles, logs, or media.

If a requirement cannot be completed because an external service action is
needed, report the exact blocker and leave the code in a reviewable state. Do
not replace the missing integration with mocked data.

