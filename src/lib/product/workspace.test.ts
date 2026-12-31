import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createAnalysisRequest,
  emptyWorkspace,
  latestReview,
  renderReport,
  validateWorkspace,
} from "./workspace.ts";
import type { Workspace } from "./contracts.ts";

/** Synthetic boundary cases, not financial evidence or evaluation gold. */
function fixture(): Workspace {
  const workspace = emptyWorkspace();
  workspace.issuers.push({ id: "issuer", legalName: "Synthetic issuer" });
  workspace.bonds.push({
    id: "bond",
    issuerId: "issuer",
    name: "Synthetic bond",
    isin: "",
    identityStatus: "NEEDS_REVIEW",
    identityNote: "Test only",
  });
  for (const [id, date] of [
    ["old", "2024-06-01"],
    ["current", "2025-06-30"],
    ["future", "2026-01-01"],
    ["unknown", null],
  ] as const) {
    workspace.documents.push({
      id,
      issuerId: "issuer",
      title: id,
      type: "COMBINED_REPORT",
      publisher: "Synthetic issuer",
      sourceUrl: "",
      filename: `${id}.pdf`,
      sha256: "a".repeat(64),
      publicationDate: date,
      publicationPrecision: date ? "DAY" : "UNKNOWN",
      reportingPeriod: "2025",
      importedAt: "2026-12-11T00:00:00.000Z",
      origin: "UPLOAD",
      pages: [
        {
          number: 1,
          text: "Estimated project impact: 12 tonnes.\nNot attributable to a single bond.",
        },
      ],
    });
    workspace.evidence.push({
      id: `e-${id}`,
      documentId: id,
      page: 1,
      quote: "Estimated project impact: 12 tonnes.",
    });
    workspace.claims.push({
      id: `c-${id}`,
      issuerId: "issuer",
      bondId: null,
      documentId: id,
      evidenceIds: [`e-${id}`],
      text: "The report estimates project impact at 12 tonnes.",
      scope: "PROJECT",
      scopeDescription: "Synthetic project",
      basis: "ESTIMATE",
      eventType: "REPORTING_EVIDENCE",
      eventDate: null,
      reportingPeriod: "2025",
      metricName: "",
      valueRaw: "12",
      unit: "tonnes",
      createdAt: "2026-12-11T00:00:00.000Z",
      extractionMethod: "MANUAL",
    });
  }
  workspace.reviews.push({
    id: "review",
    claimId: "c-current",
    decision: "UNVERIFIED",
    reason: "Human decision must not enter analysis input.",
    reviewedAt: "2026-12-11T00:00:00.000Z",
  });
  return workspace;
}

test("replay filters on publication date, includes prior framework years and excludes unknown/future sources with dependent records", () => {
  const input = fixture();
  const result = createAnalysisRequest(input, "2025-12-31");
  assert.equal(result.mode, "HISTORICAL_REPLAY");
  assert.deepEqual(
    result.workspace.documents.map((doc) => doc.id),
    ["old", "current"],
  );
  assert.deepEqual(
    result.workspace.claims.map((claim) => claim.id),
    ["c-old", "c-current"],
  );
  assert.deepEqual(
    result.workspace.evidence.map((evidence) => evidence.id),
    ["e-old", "e-current"],
  );
  assert.deepEqual(result.workspace.reviews, []);
  assert.equal(input.reviews.length, 1);
  assert.equal(input.documents.length, 4);
  validateWorkspace(result.workspace);
});

test("document review keeps sources with unknown dates without inventing replay dates or verification", () => {
  const result = createAnalysisRequest(fixture());
  assert.equal(result.mode, "DOCUMENT_REVIEW");
  assert.equal(result.asOfDate, null);
  assert.equal(result.workspace.documents.length, 4);
  assert.equal(result.workspace.documents.at(-1)?.publicationDate, null);
  assert.equal(result.workspace.claims.at(-1)?.scope, "PROJECT");
  assert.equal(result.workspace.claims.at(-1)?.basis, "ESTIMATE");
});

test("analysis payload sends only pages cited by the included evidence", () => {
  const workspace = fixture();
  // Add an extra page to a document that carries no cited evidence for it.
  workspace.documents[1].pages.push({ number: 2, text: "Unrelated page with no cited evidence." });
  const request = createAnalysisRequest(workspace, null);
  const currentDoc = request.workspace.documents.find((doc) => doc.id === "current");
  assert.ok(currentDoc);
  assert.deepEqual(currentDoc.pages.map((page) => page.number), [1]);
  // The cited page itself is still present for quote verification.
  assert.match(currentDoc.pages[0].text, /Estimated project impact/);
});

test("source quote must match its exact page, while PDF whitespace is normalized", () => {
  const input = fixture();
  input.evidence[0].quote = "Estimated   project impact: 12 tonnes.";
  assert.doesNotThrow(() => validateWorkspace(input));
  input.evidence[0].quote = "Measured impact: 120 tonnes.";
  assert.throws(() => validateWorkspace(input), /quote must match/);
});

test("boundary rejects orphan evidence, cross-issuer bond assignments and guessed publication precision", () => {
  const orphan = fixture();
  orphan.claims[0].evidenceIds = ["missing"];
  assert.throws(() => validateWorkspace(orphan), /evidence on claim/);
  const wrongIssuer = fixture();
  wrongIssuer.issuers.push({ id: "other", legalName: "Other issuer" });
  wrongIssuer.bonds.push({ ...wrongIssuer.bonds[0], id: "other-bond", issuerId: "other" });
  wrongIssuer.claims[0].bondId = "other-bond";
  assert.throws(() => validateWorkspace(wrongIssuer), /mismatched bond/);
  const wrongDate = fixture();
  wrongDate.documents[3].publicationPrecision = "DAY";
  assert.throws(() => validateWorkspace(wrongDate), /precision disagree/);
});

test("human decisions append history and report preserves scope, estimates and page citations", () => {
  const input = fixture();
  input.reviews.push({
    ...input.reviews[0],
    id: "review-2",
    decision: "SUPPORTED",
    reason: "Source supports the estimate wording.",
  });
  assert.equal(latestReview(input, input.claims[1])?.decision, "SUPPORTED");
  assert.equal(input.reviews.length, 2);
  const report = renderReport(input);
  assert.match(report, /PROJECT — Synthetic project/);
  assert.match(report, /ESTIMATE/);
  assert.match(report, /PDF page 1/);
  assert.match(report, /Publication date: UNKNOWN/);
  assert.match(report, /Human review: PENDING/);
});

test("extraction provenance round-trips through validation and analysis input", () => {
  const input = fixture();
  const claim = input.claims.find((row) => row.id === "c-current")!;
  claim.extractionMethod = "LLM";
  claim.extractionModel = "Qwen3.8-Flash";
  claim.extractionPromptVersion = "extraction-v1";
  claim.extractionAt = "2026-12-22T08:00:00.000Z";
  claim.extractionTokens = { prompt: 1_159, completion: 533 };
  const checked = validateWorkspace(input);
  const saved = checked.claims.find((row) => row.id === "c-current")!;
  assert.equal(saved.extractionMethod, "LLM");
  assert.equal(saved.extractionModel, "Qwen3.8-Flash");
  assert.deepEqual(saved.extractionTokens, { prompt: 1_159, completion: 533 });
  const request = createAnalysisRequest(checked, null);
  const round = request.workspace.claims.find((row) => row.id === "c-current")!;
  assert.equal(round.extractionPromptVersion, "extraction-v1");
});

test("workspaces saved before provenance still validate as-is", () => {
  const input = fixture();
  assert.equal(input.claims[0].extractionModel, undefined);
  const checked = validateWorkspace(input);
  assert.equal(checked.claims[0].extractionMethod, "MANUAL");
  assert.equal(checked.claims[0].extractionTokens, undefined);
  assert.equal(checked.claims[0].extractionUncertainty, undefined);
  assert.equal(checked.claims[0].extractionRunId, undefined);
});

test("uncertainty and run references round-trip, and old claims without them stay valid", () => {
  const input = fixture();
  const claim = input.claims.find((row) => row.id === "c-current")!;
  claim.extractionMethod = "LLM";
  claim.extractionModel = "Qwen3.8-Flash";
  claim.extractionPromptVersion = "extraction-v2";
  claim.extractionAt = "2026-12-22T08:00:00.000Z";
  claim.extractionUncertainty = {
    kind: "EXTRACTION_AMBIGUOUS",
    reason: "Table cells wrap across lines.",
  };
  claim.extractionRunId = "run-1";
  claim.extractionBatchId = "batch-1";
  const checked = validateWorkspace(input);
  const saved = checked.claims.find((row) => row.id === "c-current")!;
  assert.equal(saved.extractionUncertainty?.kind, "EXTRACTION_AMBIGUOUS");
  assert.equal(saved.extractionRunId, "run-1");
  assert.equal(saved.extractionBatchId, "batch-1");
  const request = createAnalysisRequest(checked, null);
  const round = request.workspace.claims.find((row) => row.id === "c-current")!;
  assert.equal(round.extractionUncertainty?.reason, "Table cells wrap across lines.");
  assert.equal(round.extractionRunId, "run-1");

  const bad = fixture();
  (bad.claims[0] as { extractionUncertainty?: unknown }).extractionUncertainty = {
    kind: "VERIFICATION_CONFIDENCE",
    reason: "0.9",
  };
  assert.throws(() => validateWorkspace(bad));
});

test("exported report shows uncertainty, provenance, run reference and reconciliation issues", () => {
  const input = fixture();
  const claim = input.claims.find((row) => row.id === "c-current")!;
  claim.extractionMethod = "LLM";
  claim.extractionModel = "Qwen3.8-Flash";
  claim.extractionPromptVersion = "extraction-v2";
  claim.extractionAt = "2026-12-22T08:00:00.000Z";
  claim.extractionRunId = "run-9";
  claim.extractionUncertainty = { kind: "SOURCE_INCOMPLETE", reason: "Footnote is missing." };
  const issues = new Map([
    [
      "c-current",
      [
        {
          code: "UNIT_NOT_FOUND" as const,
          field: "unit" as const,
          severity: "REVIEW" as const,
          message: "Unit \"tonnes\" was not found in the cited text.",
        },
      ],
    ],
  ]);
  const report = renderReport(input, issues);
  assert.match(report, /Extraction uncertainty: SOURCE_INCOMPLETE — Footnote is missing\./);
  assert.match(report, /Extraction uncertainty: none flagged/);
  assert.match(report, /Extraction run: run-9/);
  assert.match(report, /Qwen3\.8-Flash · extraction-v2/);
  assert.match(report, /Reconciliation issues \(for human review, claim unchanged\)/);
  assert.match(report, /UNIT_NOT_FOUND/);
});

test("renderReport can include automated findings and review decisions", () => {
  const input = fixture();
  const analysis = {
    source: "file",
    result: {
      requestId: "run-1",
      engine: { name: "verigreen-graph", version: "1.2.2" },
      findings: [
        {
          id: "F-G1-B-1",
          claimIds: ["c-old"],
          evidenceIds: ["e-old"],
          status: "UNVERIFIED" as const,
          alertDecision: "NEEDS_REVIEW" as const,
          reason: "Example reason",
          nextAction: "Check the page",
        },
      ],
    } as never,
  };
  const report = renderReport(input, undefined, analysis);
  assert.match(report, /Automated findings and human decisions/);
  assert.match(report, /F-G1-B-1 \(pending human review\)/);
  assert.match(report, /Example reason/);
  assert.match(report, /verigreen-graph 1\.2\.2/);
  assert.doesNotMatch(report, /No automated graph analysis has been run/);
});

test("pinned AAHK package contains source documents only, with no gold labels or guessed publication dates", () => {
  const pilot = validateWorkspace(
    JSON.parse(
      readFileSync(new URL("../../../public/pilot/workspace.json", import.meta.url), "utf8"),
    ),
  );
  assert.equal(pilot.documents.length, 3);
  assert.equal(
    pilot.documents.reduce((count, doc) => count + doc.pages.length, 0),
    57,
  );
  assert.ok(
    pilot.documents.every(
      (doc) => doc.publicationDate === null && doc.publicationPrecision === "UNKNOWN",
    ),
  );
  assert.deepEqual(pilot.claims, []);
  assert.deepEqual(pilot.reviews, []);
  assert.equal(createAnalysisRequest(pilot, "2025-12-31").workspace.documents.length, 0);
});

test("AAHK DEV pack has the pinned document and claim counts at each replay date", () => {
  const pack = validateWorkspace(
    JSON.parse(
      readFileSync(
        new URL("../../../../FinGraph_GreenBond_Data/05_Product_Bridge/workspace_dev.json", import.meta.url),
        "utf8",
      ),
    ),
  );
  assert.equal(pack.documents.length, 5);
  assert.equal(pack.claims.length, 16);

  for (const [date, documentIds, claimCount] of [
    ["2025-12-31", "D001,D002,D003,D004,D005", 16],
    ["2024-09-01", "D001,D002,D004,D005", 9],
    ["2023-01-15", "D001,D002", 2],
  ] as const) {
    const request = createAnalysisRequest(pack, date);
    assert.equal(
      request.workspace.documents.map((doc) => doc.id).sort().join(","),
      documentIds,
    );
    assert.equal(request.workspace.claims.length, claimCount);
    assert.deepEqual(request.workspace.reviews, []);
  }
});
