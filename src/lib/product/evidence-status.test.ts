import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { AnalysisFinding, ClaimReview, Workspace } from "./contracts.ts";
import { checkQuote, evidenceStatus } from "./evidence-status.ts";
import { parseRecordPack } from "./import.ts";
import { createAnalysisRequest, emptyWorkspace, latestReview, renderReport, validateWorkspace } from "./workspace.ts";

const at = "2026-08-01T11:00:00Z";
const dev = validateWorkspace(JSON.parse(readFileSync(
  new URL("../../../public/pilot/workspace.dev.json", import.meta.url), "utf8",
)));

/** Synthetic mixed document: the second page contains accepted OCR text. */
function fixture(): Workspace {
  return validateWorkspace({
    ...emptyWorkspace(),
    issuers: [{ id: "i", legalName: "Test issuer" }],
    documents: [{
      id: "d", issuerId: "i", title: "Test report", type: "OTHER", publisher: "", sourceUrl: "",
      filename: "test.pdf", sha256: "0".repeat(64), publicationDate: null, publicationPrecision: "UNKNOWN",
      reportingPeriod: "", importedAt: at, origin: "UPLOAD",
      pages: [
        { number: 1, text: "Native page. Project cost: HK$12 million." },
        { number: 2, text: "Scanned page. Total\nallocated: HK$１０ million.",
          ocr: { engine: "test (eng)", confidence: 42, at, needsReview: true } },
      ],
    }],
    claims: [{
      id: "c", issuerId: "i", bondId: null, documentId: "d", evidenceIds: ["scan"],
      text: "HK$10 million allocated.", eventType: "PROCEEDS_ALLOCATION", scope: "PROJECT",
      scopeDescription: "Test project", basis: "REPORTED_ACTUAL", eventDate: null, reportingPeriod: "",
      metricName: "Allocation", valueRaw: "10", unit: "HK$ million", createdAt: at,
      extractionMethod: "LLM", extractionModel: "test-model", extractionRunId: "run-1", extractionBatchId: "batch-2",
    }],
    evidence: [
      { id: "scan", documentId: "d", page: 2, quote: "Total  allocated:\nHK$10 million." },
      { id: "native", documentId: "d", page: 1, quote: "Project cost: HK$12 million." },
    ],
  });
}

function review(decision: ClaimReview["decision"], id = "a"): ClaimReview {
  return { id, claimId: "c", decision, reviewedAt: at, reason: `Recorded reason ${id}` };
}

test("original AAHK claims remain manual, unreviewed and undated for freshness", () => {
  assert.equal(dev.claims.length, 16);
  for (const claim of dev.claims) {
    const status = evidenceStatus(dev, claim);
    assert.equal(status.reviewLabel, "Pending human review");
    assert.equal(status.counts.MATCHED, claim.evidenceIds.length);
    for (const row of status.citations) {
      assert.equal(row.origin, "Manual");
      assert.equal(row.freshness, "UNKNOWN");
      assert.equal(row.g7Mismatch, false);
    }
  }
});

test("accepted OCR + AI can match while the page stays flagged and the claim stays pending", () => {
  const workspace = parseRecordPack(JSON.stringify(fixture()));
  const original = structuredClone(workspace);
  const status = evidenceStatus(workspace, workspace.claims[0]);
  const row = status.citations[0];
  assert.equal(row.origin, "OCR-assisted · AI-extracted");
  assert.equal(row.check, "OCR text: Matched");
  assert.match(row.ocrDetails!, /test \(eng\).*42%.*Flagged for review.*Check the original image/);
  assert.equal(status.reviewLabel, "Pending human review");
  assert.equal(row.freshness, "UNKNOWN");
  assert.deepEqual(workspace, original);
  assert.deepEqual(createAnalysisRequest(workspace).workspace.claims, original.claims);
});

test("page provenance and claim reviews stay independent when citations are shared", () => {
  const workspace = fixture();
  const claim = workspace.claims[0];
  claim.evidenceIds.push("native");
  const manual = { ...claim, id: "other", extractionMethod: "MANUAL" as const };
  workspace.claims.push(manual);
  workspace.reviews.push(review("SUPPORTED"));
  const ai = evidenceStatus(workspace, claim);
  const other = evidenceStatus(workspace, manual);
  assert.deepEqual(ai.citations.map((row) => row.origin), ["OCR-assisted · AI-extracted", "AI-extracted"]);
  assert.deepEqual(other.citations.map((row) => row.origin), ["OCR-assisted · Manual", "Manual"]);
  assert.equal(other.citations[1].ocrDetails, undefined);
  assert.equal(other.reviewLabel, "Pending human review");
  assert.equal(ai.reviewLabel, "Supported");
});

test("C006 requires a contiguous passage on its own page and preserves original line breaks", () => {
  const w = structuredClone(dev);
  const claim = w.claims.find((row) => row.id === "C006")!;
  const item = w.evidence.find((row) => row.id === claim.evidenceIds[0])!;
  const quote = item.quote;
  item.page = 1;
  assert.equal(evidenceStatus(w, claim).citations[0].match, "MISMATCH");
  assert.throws(() => validateWorkspace(w), /quote must match/);
  item.page = 10;
  item.quote = quote.replace("6,177", "6,178");
  assert.throws(() => validateWorkspace(w), /quote must match/);
  item.quote = quote.replace("2022 Green Bond: HK$5,498 million ", "");
  assert.throws(() => validateWorkspace(w), /quote must match/);
  item.quote = quote.replace(" 2023", "\n  2023");
  assert.ok(renderReport(validateWorkspace(w)).includes(`> ${item.quote.replace("\n", "\n> ")}`));
});

test("blank quotes fail both evidence and document–bond link import gates", () => {
  const blank = "\u3000 \t\n\u00a0";
  assert.equal(checkQuote(blank, "word"), "NOT_CHECKED");
  assert.equal(checkQuote("word", blank), "NOT_CHECKED");
  const w = structuredClone(dev);
  w.documentBondLinks[0].quote = blank;
  assert.throws(() => parseRecordPack(JSON.stringify(w)), /matching source quote/);
  w.evidence[0].quote = blank;
  assert.throws(() => parseRecordPack(JSON.stringify(w)), /quote must match/);
});

test("missing page, document, reference or unrelated document never implies a mismatch or match", () => {
  const w = fixture();
  const claim = w.claims[0];
  for (const change of [{ page: 3 }, { documentId: "other" }, { id: "other" }]) {
    const copy = structuredClone(w);
    Object.assign(copy.evidence[0], change);
    assert.equal(evidenceStatus(copy, claim).citations[0].match, "NOT_CHECKED");
    assert.throws(() => validateWorkspace(copy));
  }
  w.documents = [];
  assert.equal(evidenceStatus(w, claim).citations[0].match, "NOT_CHECKED");
});

test("each draft citation has its own result, including two on one page", () => {
  const w = fixture();
  w.evidence.push({ ...w.evidence[0], id: "different", quote: "Total allocated: HK$12 million." });
  w.claims[0].evidenceIds.push("native", "different", "absent");
  const status = evidenceStatus(w, w.claims[0]);
  assert.deepEqual(status.counts, { MATCHED: 2, MISMATCH: 1, NOT_CHECKED: 1 });
  assert.deepEqual(status.citations.map((row) => [row.number, row.page, row.match]), [
    [1, 2, "MATCHED"], [2, 1, "MATCHED"], [3, 2, "MISMATCH"], [4, undefined, "NOT_CHECKED"],
  ]);
  assert.throws(() => validateWorkspace(w), /quote must match/);
});

test("legacy OUTDATED remains effective under the old rules without a new content or freshness decision", () => {
  const w = fixture();
  w.reviews.push(review("OUTDATED"));
  const stored = JSON.stringify(w);
  const status = evidenceStatus(w, w.claims[0], "vi");
  assert.equal(status.reviewLabel, "Quyết định cũ: lỗi thời · chưa ghi riêng đánh giá nội dung");
  assert.equal(status.contentReview, undefined);
  assert.equal(status.citations[0].freshness, "UNKNOWN");
  assert.equal(latestReview(w, w.claims[0])?.decision, "OUTDATED");
  const report = renderReport(w);
  assert.match(report, /OUTDATED — Legacy decision: Outdated.*2026-08-01/);
  assert.match(report, /Recorded reason a/);
  assert.doesNotMatch(report, /UNVERIFIED|Superseded|Freshness: Outdated/);
  assert.equal(JSON.stringify(w), stored);
});

test("older content decisions remain historical after OUTDATED, sorted by timestamp then ID", () => {
  const w = fixture();
  w.reviews.push(review("OUTDATED", "b"), review("SUPPORTED", "a"), {
    ...review("CONTRADICTED", "z"), reviewedAt: "2025-04-30T15:00:00Z",
  });
  const status = evidenceStatus(w, w.claims[0]);
  assert.equal(status.contentReview, undefined);
  assert.equal(status.review?.id, "b");
  assert.match(status.reviewLabel, /historical only.*Supported.*2026-08-01/);
  assert.doesNotMatch(status.reviewLabel, /Contradicted/);
  assert.deepEqual(w.reviews.map((row) => row.id), ["b", "a", "z"]);
});

test("finding decisions never become claim decisions; explicit UNVERIFIED differs from pending", () => {
  const w = fixture();
  w.reviews.push({ ...review("UNVERIFIED", "z"), findingId: "F-G7-b" });
  assert.equal(evidenceStatus(w, w.claims[0]).reviewLabel, "Pending human review");
  w.reviews.push(review("UNVERIFIED"));
  assert.equal(evidenceStatus(w, w.claims[0]).reviewLabel, "Insufficient evidence");
  w.reviews.push(review("CONTRADICTED", "b"));
  assert.equal(evidenceStatus(w, w.claims[0]).reviewLabel, "Contradicted");
});

test("only explicit G7 mismatches for the claim and citation accompany the local check", () => {
  const w = fixture();
  w.claims[0].evidenceIds.push("native");
  const finding: AnalysisFinding = {
    id: "F-G7-b", status: "UNVERIFIED", alertDecision: "NEEDS_REVIEW", claimIds: ["c"],
    evidenceIds: ["scan"], reason: "Quote mismatch", nextAction: "Check source",
  };
  const findings = [finding, { ...finding, id: "F-G1-b", status: "OUTDATED" as const, evidenceIds: ["native"] },
    { ...finding, id: "F-G7-other", claimIds: ["other"], evidenceIds: ["native"] }];
  const status = evidenceStatus(w, w.claims[0], "en", findings);
  assert.equal(status.reviewLabel, "Pending human review");
  assert.deepEqual(status.citations.map((row) => [row.match, row.g7Mismatch, row.freshness]), [
    ["MATCHED", true, "UNKNOWN"], ["MATCHED", false, "UNKNOWN"],
  ]);
  const report = renderReport(w, undefined, { source: "http", result: {
    contractVersion: "sentinel-analysis-v1", requestId: "test", findings: [finding],
  } });
  assert.match(report, /OCR text: Matched\n- G7 service: Mismatch. Review the source./);
  assert.equal(report.match(/G7 service:/g)?.length, 1);
});

for (const [locale, origin, check, human, freshness] of [
  ["en", "OCR-assisted · AI-extracted", "OCR text: Matched", "Insufficient evidence", "Freshness: Unknown"],
  ["vi", "Có hỗ trợ OCR · Trích xuất bằng AI", "Văn bản OCR: Khớp", "Chưa đủ bằng chứng", "Độ mới: Chưa rõ"],
  ["zh", "OCR 輔助 · 由 AI 擷取", "OCR 文字: 相符", "證據不足", "時效性: 不詳"],
] as const) {
  test(`${locale}: local Markdown includes each citation, original text and all four dimensions`, () => {
    const w = fixture();
    w.claims[0].evidenceIds.push("native");
    w.reviews.push(review("UNVERIFIED"));
    const report = renderReport(w, undefined, null, locale);
    const status = evidenceStatus(w, w.claims[0], locale);
    for (const value of [origin, check, human, freshness, status.summary, "test-model", "run-1", "batch-2",
      "Total  allocated:\n> HK$10 million.", "Project cost: HK$12 million."]) {
      assert.ok(report.includes(value), value);
    }
    assert.equal(report.split(freshness).length - 1, 2);
    assert.equal(report.split(origin).length - 1, 1);
  });
}
