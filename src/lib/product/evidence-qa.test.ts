import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { Workspace } from "./contracts.ts";
import { answerEvidence } from "./evidence-qa.ts";
import { reportScope } from "./report-scope.ts";
import { validateWorkspace } from "./workspace.ts";

const dev = validateWorkspace(
  JSON.parse(
    readFileSync(new URL("../../../public/pilot/workspace.dev.json", import.meta.url), "utf8"),
  ),
);
const ask = (q: string, w = dev) => answerEvidence(w, w.claims, q);
const ids = (q: string) => ask(q).rows.map((r) => r.claim.id);

test("the earlier split is dated separately from the latest allocation evidence", () => {
  for (const q of [
    "Financing vs refinancing?",
    "Tỷ lệ tài trợ mới và tái tài trợ?",
    "新融資和再融資各佔多少？",
  ]) {
    const answer = ask(q);
    assert.deepEqual(
      answer.rows.map((h) => [h.day, h.claim.valueRaw, h.showValue, h.citations[0].page]),
      [
        ["2023-03-31", "51", true, 6],
        ["2023-03-31", "49", true, 6],
      ],
    );
    assert.deepEqual(
      answer.gaps.map((g) => [g.day, g.citations[0].quote]),
      [["2025-03-31", "This issuance was fully allocated as of 31 March 2025."]],
    );
    assert.equal(answer.changes.length, 0);
  }
});

test("explicit dates and latest requests do not fall back to older ratios", () => {
  for (const q of [
    "Latest split?",
    "Split for the 2023 Green Bond as of March 31, 2025?",
    "Refinancing 2025-03-31",
    "split FY2024/25",
    "Tái tài trợ tại 31/03/2025?",
    "Tỷ lệ tái cấp vốn ngày 31 tháng 3 năm 2025?",
    "2025年3月31日再融資比例？",
  ]) {
    const a = ask(q);
    assert.deepEqual(a.rows, [], q);
    assert.deepEqual(
      a.gaps.map((h) => h.day),
      ["2025-03-31"],
      q,
    );
    assert.doesNotMatch(JSON.stringify(a), /New financing 51%|Refinancing 49%|D005/);
  }
  assert.deepEqual(ids("split on 31 March 2023"), ["C011", "C012"]);
  assert.deepEqual(ids("split on 30 March 2023"), []);
  assert.deepEqual(ids("split 2022/23"), ["C011", "C012"]);
  assert.equal(ask("2022 Green Bond split").gaps.length, 0);
  assert.equal(ask("split 2024").gaps[0].claim.valueRaw, "fully allocated or earmarked");
});

test("cutoff, selection, empty scope and an explicit year never expand to other evidence", () => {
  const scoped = reportScope(dev, dev.claims, "2024-09-01", null, null).selected;
  const answer = answerEvidence(dev, scoped, "financing split");
  assert.equal(answer.gaps[0].day, "2024-03-31");
  assert.doesNotMatch(JSON.stringify(answer), /2025|D003/);
  assert.equal(answerEvidence(dev, scoped, "split in 2025").gaps.length, 0);
  assert.equal(answerEvidence(dev, [], "split").rows.length, 0);
  const one = answerEvidence(dev, scoped, "Compare T2");
  assert.equal(one.insufficient, true);
  assert.equal(one.changes.length, 0);
  assert.deepEqual(
    one.rows.map((r) => r.claim.id),
    ["C005"],
  );
  const partial = answerEvidence(
    dev,
    dev.claims.filter((c) => c.id === "C011"),
    "split",
  );
  assert.doesNotMatch(JSON.stringify(partial), /49%|C012|2025-03-31/);
});

test("like-for-like T2 and estimated emissions comparisons retain both actual page quotes", () => {
  for (const q of [
    "How did T2 allocation change?",
    "So sánh phân bổ vốn cho T2",
    "T2 的資金分配有何變化？",
  ]) {
    const a = ask(q);
    assert.deepEqual(
      a.changes.map((r) => [r.start, r.end, r.from.claim.valueRaw, r.to.claim.valueRaw, r.delta]),
      [["2024-03-31", "2025-03-31", "6051", "6177", "126"]],
    );
    assert.ok(
      a.rows.every(
        (r) =>
          r.claim.scope === "PROJECT" &&
          r.citations[0].page === 10 &&
          r.citations[0].quote === dev.evidence.find((e) => e.id === r.claim.evidenceIds[0])?.quote,
      ),
    );
  }
  for (const q of ["T2 avoided CO₂e", "So sanh luong phat thai tranh duoc", "比較避免的排放量"]) {
    const a = ask(q);
    assert.deepEqual(
      a.changes.map((r) => [r.from.claim.valueRaw, r.to.claim.valueRaw, r.delta]),
      [["17500", "17100", "-400"]],
    );
    assert.ok(a.rows.every((r) => r.claim.basis === "ESTIMATE" && r.decision === undefined));
  }
  assert.deepEqual(
    ask("Compare T2 and emissions").changes.map((c) => c.delta),
    ["126", "-400"],
  );
  assert.deepEqual(ids("What were measured emissions?"), []);
  assert.deepEqual(ids("T2 allocation for 2024"), ["C005"]);
  assert.deepEqual(ids("water allocated to T2"), []);
  assert.deepEqual(ids("What is the total allocation?"), ["C002"]);
  assert.deepEqual(ids("What is the dividend policy?"), []);
  assert.deepEqual(ids("Sustainalytics"), ["C013"]);
});

test("partial, incompatible, ambiguous or disputed evidence never creates a delta", () => {
  for (const override of [
    { scopeDescription: "Terminal 1" },
    { basis: "ESTIMATE" as const },
    { unit: "USD million" },
    { eventDate: "2024-03-31" },
    { valueRaw: "5498" },
    { valueRaw: "123456" },
    {
      extractionUncertainty: { kind: "SOURCE_INCOMPLETE" as const, reason: "Table header missing" },
    },
  ]) {
    const w = structuredClone(dev);
    Object.assign(
      w.claims.find((c) => c.id === "C006")!,
      override,
    );
    assert.deepEqual(ask("Compare T2 allocation", w).changes, [], JSON.stringify(override));
  }
  const w = structuredClone(dev);
  const claim = w.claims.find((c) => c.id === "C006")!;
  const e = w.evidence.find((row) => row.id === claim.evidenceIds[0])!;
  e.quote = "Text never found on the page";
  assert.equal(ask("Compare T2", w).rows.length, 1);
  claim.evidenceIds = ["EV005"];
  assert.equal(ask("Compare T2", w).rows.length, 1);
});

test("claim-level review is independent of findings; no free-form reasons are exposed", () => {
  const w = structuredClone(dev);
  const review: Workspace["reviews"][number] = {
    id: "first",
    claimId: "C005",
    decision: "CONTRADICTED",
    reason: "private comment",
    reviewedAt: "2026-02-01T00:00:00Z",
  };
  w.reviews.push(review, { ...review, id: "second", claimId: "C006", findingId: "F1" });
  const result = ask("Compare T2", w);
  assert.equal(result.rows[0].decision, "CONTRADICTED");
  assert.equal(result.rows[0].showValue, false);
  assert.equal(result.rows[1].decision, undefined);
  assert.deepEqual(result.changes, []);
  assert.doesNotMatch(JSON.stringify(result), /private comment/);
  for (const q of ["pending human review", "chờ rà soát", "待人工覆核"]) {
    assert.equal(ask(q, w).rows.length, w.claims.length - 1);
  }
});

test("uploaded claims with different data use exact printed decimals and units", () => {
  const w = structuredClone(dev);
  w.claims = w.claims.filter((c) => c.id === "C005" || c.id === "C006");
  for (const [i, c] of w.claims.entries()) {
    c.metricName = "Habitat restored";
    c.scopeDescription = "Wetland";
    c.valueRaw = ["9007199254740993.30", "9007199254740994.45"][i];
    c.unit = "hectares";
    const e = w.evidence.find((row) => row.id === c.evidenceIds[0])!;
    e.quote = `Habitat restored ${c.reportingPeriod}: ${c.valueRaw} hectares`;
    const doc = w.documents.find((d) => d.id === c.documentId)!;
    doc.pages[e.page - 1].text = e.quote;
  }
  const a = ask("What habitat was restored?", w);
  assert.equal(a.changes[0].delta, "1.15");
  assert.deepEqual(a, ask("What habitat was restored?", w));
});
