import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_BUDGET_USD,
  budgetAllows,
  classifyExtractionFailure,
  estimateBatch,
  estimateCostUsd,
  estimatePageTokens,
  extractionCacheKey,
  fitPagesToLimits,
  sha256Hex,
} from "./pipeline.ts";
import {
  EXTRACTION_MAX_CHARS,
  EXTRACTION_MAX_PAGES,
  EXTRACTION_PAGE_CHAR_LIMIT,
} from "./extraction.ts";

test("fitPagesToLimits enforces per-page and total character limits and caps page count", () => {
  const pages = Array.from({ length: 8 }, (_, index) => ({
    number: index + 1,
    text: "a".repeat(index === 0 ? 7_500 : 5_000),
  }));
  const fitted = fitPagesToLimits(pages);
  assert.equal(fitted.pages.length, EXTRACTION_MAX_PAGES);
  assert.equal(fitted.pages[0].text.length, EXTRACTION_PAGE_CHAR_LIMIT);
  assert.deepEqual(fitted.truncated, [1, 4, 5, 6]);
  assert.deepEqual(fitted.dropped, [7, 8]);
  const total = fitted.pages.reduce((sum, page) => sum + page.text.length, 0);
  assert.ok(total <= EXTRACTION_MAX_CHARS);
  assert.equal(total, 6_000 + 5_000 + 5_000 + 4_000);
});

test("cache identity changes with page hash, model, prompt, rules or schema", () => {
  const base = {
    pageHash: "h1",
    model: "Qwen3.8-Flash",
    promptVersion: "extraction-v2",
    rulesVersion: "rules-v1",
    schemaVersion: "sentinel-v1",
  };
  const key = extractionCacheKey(base);
  assert.equal(extractionCacheKey({ ...base }), key);
  assert.notEqual(extractionCacheKey({ ...base, pageHash: "h2" }), key);
  assert.notEqual(extractionCacheKey({ ...base, model: "other" }), key);
  assert.notEqual(extractionCacheKey({ ...base, promptVersion: "extraction-v3" }), key);
  assert.notEqual(extractionCacheKey({ ...base, rulesVersion: "rules-v2" }), key);
  assert.notEqual(extractionCacheKey({ ...base, schemaVersion: "sentinel-v2" }), key);
});

test("estimates scale with page characters and the budget guard blocks overspend", () => {
  const small = estimatePageTokens(1_000);
  const large = estimatePageTokens(5_000);
  assert.ok(large.prompt > small.prompt);
  assert.equal(small.completion, large.completion);
  const batch = estimateBatch([1_000, 5_000]);
  assert.equal(batch.calls, 2);
  assert.equal(batch.tokens.prompt, small.prompt + large.prompt);
  assert.ok(batch.costUsd > 0);
  assert.equal(batch.costUsd, estimateCostUsd(batch.tokens));

  assert.equal(DEFAULT_BUDGET_USD > 0, true);
  assert.equal(budgetAllows(0.05, 0.04, 0.01), true);
  assert.equal(budgetAllows(0.05, 0.04, 0.02), false);
  assert.equal(budgetAllows(0, 0, 0.000001), false);
});

test("failure classifier stops the batch on auth, quota, credit, timeout and server errors", () => {
  for (const input of [
    { httpStatus: 401 },
    { httpStatus: 403 },
    { httpStatus: 429 },
    { httpStatus: 502, upstreamStatus: 402 },
    { timedOut: true },
    { httpStatus: 502, upstreamStatus: 503 },
    { error: "Invalid API key" },
    { error: "insufficient balance" },
  ]) {
    const verdict = classifyExtractionFailure(input);
    assert.equal(verdict.stop, true, JSON.stringify(input));
    assert.ok(verdict.message.length > 10);
  }
  assert.equal(classifyExtractionFailure({ httpStatus: 502, upstreamStatus: 402 }).kind, "NO_CREDIT");
  assert.equal(classifyExtractionFailure({ httpStatus: 429 }).kind, "RATE_LIMIT");
  assert.equal(classifyExtractionFailure({ timedOut: true }).kind, "TIMEOUT");
  assert.equal(classifyExtractionFailure({ httpStatus: 502, upstreamStatus: 401 }).kind, "AUTH");
  // A per-request validation problem is not a reason to abort the whole batch.
  const unknown = classifyExtractionFailure({ httpStatus: 400, error: "The request was not valid." });
  assert.equal(unknown.stop, false);
  assert.match(unknown.message, /not valid/);
});

test("sha256Hex is deterministic and content-sensitive", async () => {
  const a = await sha256Hex("same page text");
  const b = await sha256Hex("same page text");
  const c = await sha256Hex("same page text.");
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, b);
  assert.notEqual(a, c);
});
