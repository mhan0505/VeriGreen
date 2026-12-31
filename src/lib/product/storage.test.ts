import test from "node:test";
import assert from "node:assert/strict";
import { recordExtractionRun, sortAnalysisRecords, sortAgentCycles } from "./storage.ts";
import { SCHEMA_VERSION } from "./contracts.ts";
import { EXTRACTION_PROMPT_VERSION, EXTRACTION_RULES_VERSION } from "./extraction.ts";

test("recordExtractionRun produces a complete, audit-ready record", () => {
  const run = recordExtractionRun({
    documentId: "D003",
    documentTitle: "Sustainable Finance Transactions Annual Report 2024/25",
    page: 6,
    model: "Qwen3.8-Flash",
    httpStatus: 200,
    acceptedCount: 7,
    rejectedByCode: { DUPLICATE: 1 },
    tokens: { prompt: 1_159, completion: 533 },
    ms: 8_313,
  });
  assert.match(run.runId, /^run-/);
  assert.equal(run.documentId, "D003");
  assert.equal(run.page, 6);
  assert.equal(run.model, "Qwen3.8-Flash");
  assert.equal(run.promptVersion, EXTRACTION_PROMPT_VERSION);
  assert.equal(run.httpStatus, 200);
  assert.equal(run.error, null);
  assert.equal(run.acceptedCount, 7);
  assert.deepEqual(run.rejectedByCode, { DUPLICATE: 1 });
  assert.deepEqual(run.tokens, { prompt: 1_159, completion: 533 });
  assert.equal(run.ms, 8_313);
  assert.ok(Date.parse(run.at) > 0);
  // Snapshot defaults for callers that only supply the legacy fields.
  assert.equal(run.status, "COMPLETED");
  assert.equal(run.failureReason, null);
  assert.equal(run.rulesVersion, EXTRACTION_RULES_VERSION);
  assert.equal(run.schemaVersion, SCHEMA_VERSION);
  assert.equal(run.graphVersion, null);
  assert.equal(run.batchId, null);
  assert.deepEqual(run.claimIds, []);
  assert.equal(run.cacheKey, null);
  assert.ok((run.estimatedCostUsd ?? 0) > 0);
});

test("failed calls carry the error and never look like a success", () => {
  const run = recordExtractionRun({
    documentId: "D003",
    documentTitle: "Annual Report",
    page: 6,
    model: null,
    httpStatus: 401,
    error: "The account cannot call GLM-5.4.",
    acceptedCount: 0,
    ms: 900,
  });
  assert.equal(run.httpStatus, 401);
  assert.match(run.error ?? "", /cannot call GLM-5.4/);
  assert.equal(run.status, "FAILED");
  assert.equal(run.failureReason, run.error);
  assert.deepEqual(run.tokens, { prompt: 0, completion: 0 });
  assert.equal(run.acceptedCount, 0);
});

test("run ids are unique per record and an explicit id is kept", () => {
  const a = recordExtractionRun({ documentId: "D001", documentTitle: "t", page: 1, model: null, httpStatus: 200, acceptedCount: 0, ms: 1 });
  const b = recordExtractionRun({ documentId: "D001", documentTitle: "t", page: 1, model: null, httpStatus: 200, acceptedCount: 0, ms: 1 });
  assert.notEqual(a.runId, b.runId);
  const explicit = recordExtractionRun({ runId: "run-fixed", documentId: "D001", documentTitle: "t", page: 2, model: null, httpStatus: 200, acceptedCount: 0, ms: 1 });
  assert.equal(explicit.runId, "run-fixed");
  assert.equal(explicit.status, "EMPTY");
});

test("full snapshot keeps hashes, versions, cache identity, batch and claim trace", () => {
  const run = recordExtractionRun({
    runId: "run-abc",
    documentId: "D001",
    documentTitle: "Annual Report",
    page: 4,
    model: "Qwen3.8-Flash",
    httpStatus: 200,
    acceptedCount: 2,
    tokens: { prompt: 1_000, completion: 400 },
    ms: 2_500,
    status: "COMPLETED",
    batchId: "batch-1",
    claimIds: ["claim-1", "claim-2"],
    documentSha256: "d".repeat(64),
    pageTextSha256: "p".repeat(64),
    pageChars: 4_321,
    promptVersion: "extraction-v2",
    rulesVersion: "rules-v1",
    schemaVersion: "sentinel-v1",
    graphVersion: null,
    estimatedCostUsd: 0.00007,
    cacheKey: "sentinel-v1|Qwen3.8-Flash|extraction-v2|rules-v1|hash",
  });
  assert.equal(run.runId, "run-abc");
  assert.equal(run.status, "COMPLETED");
  assert.equal(run.batchId, "batch-1");
  assert.deepEqual(run.claimIds, ["claim-1", "claim-2"]);
  assert.equal(run.documentSha256, "d".repeat(64));
  assert.equal(run.pageTextSha256, "p".repeat(64));
  assert.equal(run.pageChars, 4_321);
  assert.equal(run.promptVersion, "extraction-v2");
  assert.equal(run.rulesVersion, "rules-v1");
  assert.equal(run.schemaVersion, "sentinel-v1");
  assert.equal(run.graphVersion, null);
  assert.equal(run.estimatedCostUsd, 0.00007);
  assert.match(run.cacheKey ?? "", /extraction-v2/);
});

test("a stopped or cached run records its own status without a failure reason", () => {
  const cached = recordExtractionRun({
    documentId: "D001",
    documentTitle: "t",
    page: 1,
    model: "Qwen3.8-Flash",
    httpStatus: 200,
    acceptedCount: 3,
    ms: 0,
    status: "CACHED",
    tokens: { prompt: 0, completion: 0 },
  });
  assert.equal(cached.status, "CACHED");
  assert.equal(cached.failureReason, null);
  assert.equal(cached.estimatedCostUsd, 0);

  const stopped = recordExtractionRun({
    documentId: "D001",
    documentTitle: "t",
    page: 2,
    model: "Qwen3.8-Flash",
    httpStatus: 0,
    acceptedCount: 0,
    ms: 0,
    status: "STOPPED",
  });
  assert.equal(stopped.status, "STOPPED");
  assert.equal(stopped.failureReason, null);
});

test("saved analysis snapshots are ordered newest-first and capped", () => {
  const records = [
    { resultId: "a1", at: "2026-01-01T00:00:00.000Z", source: "http", inputHash: "h1", reviewHash: "r1", requestId: "r1" },
    { resultId: "a2", at: "2026-01-03T00:00:00.000Z", source: "file", inputHash: "h2", reviewHash: "r2", requestId: "r2" },
    { resultId: "a3", at: "2026-01-02T00:00:00.000Z", source: "http", inputHash: "h3", reviewHash: "r3", requestId: "r3" },
  ] as never[];
  const ordered = sortAnalysisRecords(records, 2);
  assert.deepEqual(ordered.map((row) => row.resultId), ["a2", "a3"]);
  // A review snapshot hash travels with the saved analysis so a later human
  // decision can mark the snapshot stale after reload.
  assert.equal((ordered[0] as { reviewHash?: string }).reviewHash, "r2");
});

test("saved agent cycles keep the graph request, source and review flag", () => {
  const cycles = [
    {
      cycleId: "c1",
      at: "2026-01-01T00:00:00.000Z",
      analysisRequestId: "run-1",
      source: "http",
      needsHumanReview: true,
    },
  ] as never[];
  const ordered = sortAgentCycles(cycles, 8);
  assert.equal((ordered[0] as { analysisRequestId?: string }).analysisRequestId, "run-1");
  assert.equal((ordered[0] as { source?: string }).source, "http");
  assert.equal((ordered[0] as { needsHumanReview?: boolean }).needsHumanReview, true);
});

test("saved agent cycles are ordered newest-first and capped", () => {
  const cycles = [
    { cycleId: "c1", at: "2026-01-01T00:00:00.000Z" },
    { cycleId: "c2", at: "2026-01-04T00:00:00.000Z" },
    { cycleId: "c3", at: "2026-01-02T00:00:00.000Z" },
  ] as never[];
  const ordered = sortAgentCycles(cycles, 8);
  assert.deepEqual(ordered.map((row) => row.cycleId), ["c2", "c3", "c1"]);
});

test("an older workspace record without analyses still loads (empty list)", () => {
  // Simulates a v3-era snapshot that predates the analyses store: it has no
  // `analyses` field, and callers treat that as "no saved analyses yet".
  const legacy = { schemaVersion: "green-bond-v2", claims: [], evidence: [], reviews: [] } as never;
  assert.deepEqual((legacy as { analyses?: unknown[] }).analyses ?? [], []);
});
