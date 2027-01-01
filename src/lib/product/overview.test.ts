import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { emptyWorkspace, validateWorkspace } from "./workspace.ts";
import {
  firstReviewReason,
  overviewStep,
  pageCounts,
  reviewScope,
  watchlistRows,
  type OverviewScope,
} from "./overview.ts";

const sample = validateWorkspace(
  JSON.parse(
    readFileSync(new URL("../../../public/pilot/workspace.dev.json", import.meta.url), "utf8"),
  ),
);
const scope: OverviewScope = {
  workspace: sample,
  documents: sample.documents,
  claims: sample.claims,
  pending: [],
  hasMonitorRecords: false,
  findings: null,
  stale: false,
};

test("C006 decisions separate unassessed, insufficient and still-open claims", () => {
  const workspace = structuredClone(sample);
  const counts = () => {
    const queue = reviewScope(workspace, workspace.claims);
    return [queue.pending.length, queue.unassessed.size, queue.insufficient.size];
  };
  assert.deepEqual(counts(), [16,16,0]);
  const claim = { claimId: "C006", reason: "D003 p.10" };
  workspace.reviews.push({ ...claim, id: "a", reviewedAt: "2026-01-01", decision: "UNVERIFIED" });
  assert.deepEqual(counts(), [16,15,1]);
  workspace.reviews.push({ ...claim, id: "b", reviewedAt: "2026-01-02", decision: "SUPPORTED" });
  assert.deepEqual(counts(), [15,15,0]);
  const finding = { id: "r2", claimIds: ["C005","C006"], evidenceIds: ["EV005","EV006"], reason: "Compare", nextAction: "Review", status: "UNVERIFIED", alertDecision: "NEEDS_REVIEW" } as const;
  const alerts = ["r2", "g9"].map(id => ({...finding, id, claimIds: [...finding.claimIds], evidenceIds: [...finding.evidenceIds]}));
  const queue = reviewScope(workspace, workspace.claims, alerts);
  assert.equal(queue.pending.length, 16);
  assert.equal(queue.open.get("C006")?.length, 2);
  workspace.reviews.push({ ...claim, id: "c", reviewedAt: "2026-01-03", decision: "OUTDATED" });
  assert.deepEqual(counts(), [15,16,0]);
});

test("overview starts from the existing records, even with no selected bond", () => {
  const empty = { ...scope, workspace: emptyWorkspace(), documents: [], claims: [] };
  assert.equal(overviewStep(empty), "empty");
  assert.equal(overviewStep({ ...empty, hasMonitorRecords: true }), "monitor");
  const sources = { ...empty.workspace, documents: sample.documents, issuers: sample.issuers };
  assert.equal(
    overviewStep({
      ...empty,
      workspace: sources,
      documents: sources.documents,
      hasMonitorRecords: true,
    }),
    "sources",
  );
  assert.equal(overviewStep({ ...scope, documents: [], claims: [] }), "upload");
  assert.equal(overviewStep({ ...scope, claims: [] }), "capture");
});

test("the supplied queue takes priority over missing, stale, empty and positive results", () => {
  for (const findings of [null, 0, 4]) {
    for (const stale of [true, false]) {
      assert.equal(overviewStep({ ...scope, pending: sample.claims, findings, stale }), "review");
    }
  }
  assert.equal(overviewStep(scope), "compare");
  assert.equal(overviewStep({ ...scope, stale: true, findings: null }), "compare");
  assert.equal(overviewStep({ ...scope, stale: true, findings: 0 }), "refresh");
  assert.equal(overviewStep({ ...scope, stale: true, findings: 4 }), "refresh");
  assert.equal(overviewStep({ ...scope, findings: 0 }), "report");
  assert.equal(overviewStep({ ...scope, findings: 4 }), "findings");
});

test("pending reasons use the latest claim decision, ignoring direct finding decisions", () => {
  const workspace = structuredClone(sample);
  const claim = workspace.claims[0];
  const review = {
    claimId: claim.id,
    reviewedAt: "2025-12-01T00:00:00Z",
    reason: "Check the figure",
  };
  workspace.reviews.push({ ...review, id: "3", decision: "SUPPORTED", findingId: "F1" });
  assert.equal(firstReviewReason(workspace, claim), "pending");
  workspace.reviews.push({ ...review, id: "1", decision: "UNVERIFIED" });
  assert.equal(firstReviewReason(workspace, claim), "insufficient");
  workspace.reviews.push({ ...review, id: "2", decision: "SUPPORTED" });
  assert.equal(firstReviewReason(workspace, claim), "alert");
});

test("trim page text and count flagged OCR separately without counting blank pages twice", () => {
  const ocr = { engine: "local", confidence: 75, at: "2025-12-01T00:00:00Z", needsReview: true };
  const pages = [
    { number: 1, text: "Text" },
    { number: 2, text: "  \n " },
    { number: 3, text: "Scan", ocr },
    { number: 4, text: "", ocr },
    { number: 5, text: "Scan", ocr: { ...ocr, needsReview: false } },
  ];
  assert.deepEqual(pageCounts([{ ...sample.documents[0], pages }]), {
    total: 5,
    withText: 3,
    ocrReview: 2,
    toCheck: 3,
  });
});

test("watchlist distinguishes issuer sources, scoped claims, and cited link records", () => {
  const workspace = structuredClone(sample);
  const bond = workspace.bonds[0];
  workspace.bonds.push({ ...bond, id: "other" }, { ...bond, id: "unrelated", issuerId: "new" });
  workspace.issuers.push({ id: "new", legalName: "Another issuer" });
  workspace.documentBondLinks.push({
    ...workspace.documentBondLinks[0],
    id: "rejected",
    status: "REJECTED",
  });
  const [first, sameIssuer, otherIssuer] = watchlistRows(workspace);
  assert.equal(first.issuer, "Airport Authority");
  assert.equal(first.issuerDocs, 5);
  assert.equal(first.claims, 16);
  assert.equal(first.confirmed.length, 3);
  assert.equal(first.suggested.length, 1);
  assert.equal(first.suggested[0].documentId, "D001");
  assert.equal(first.suggested[0].title, sample.documents[0].title);
  assert.equal(sameIssuer.issuerDocs, 5);
  assert.equal(sameIssuer.claims, 3);
  assert.deepEqual(sameIssuer.confirmed, []);
  assert.deepEqual(sameIssuer.suggested, []);
  assert.equal(otherIssuer.issuerDocs, 0);
  assert.equal(otherIssuer.claims, 0);
});
