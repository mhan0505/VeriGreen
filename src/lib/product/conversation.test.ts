import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { routeQuestion } from "./conversation.ts";
import { answerEvidence } from "./evidence-qa.ts";
import { evidenceQuestion } from "./evidence-qa-query.ts";
import { reportScope } from "./report-scope.ts";
import { validateWorkspace } from "./workspace.ts";

const data = validateWorkspace(
  JSON.parse(
    readFileSync(new URL("../../../public/pilot/workspace.dev.json", import.meta.url), "utf8"),
  ),
);
const question =
  "How much more did AAHK allocate to T2 Concourse from the 2023 green bond in 2025 compared with 2024?";
const answer = (q: string, cutoff = "2025-12-31") =>
  answerEvidence(data, reportScope(data, data.claims, cutoff, null, null).selected, q);

test("issue year, fiscal period, observation and publication date remain distinct", () => {
  assert.deepEqual(evidenceQuestion(question).dates, ["2025", "2024"]);
  for (const q of [
    question,
    question.replace(" from the 2023 green bond", ""),
    "T2 của trái phiếu năm 2023",
    "T2 2023年發行的綠色債券",
    "T2 tăng bao nhiêu?",
  ]) {
    assert.equal(routeQuestion(q).kind, "answer", q);
    assert.deepEqual(
      answer(q).changes.map((c) => [c.start, c.end, c.delta]),
      [["2024-03-31", "2025-03-31", "126"]],
      q,
    );
  }
  assert.deepEqual(
    answer("T2 FY2023/24").rows.map((h) => h.claim.id),
    ["C005"],
  );
  assert.equal(answer(question, "2025-08-29").changes.length, 1);
  assert.deepEqual(
    answer(question, "2025-08-28").rows.map((h) => h.claim.id),
    ["C005"],
  );
  assert.equal(answer(question, "2023-01-15").rows.length, 0);
});

test("other codes, issuers, currencies, instruments and ambiguous comparisons cannot borrow the T2 change", () => {
  for (const q of [
    "T2 01747",
    "T2 for MTR",
    "T2 for CLP",
    "T2 for BYD",
    "T2 for Cathay Pacific",
    "T2 HKEX 1747",
    "T2 ISIN XS0000000001",
    "T2 in GBP",
    "T2 for bonds issued in 2024",
    "T2 trái phiếu phát hành năm 2024",
    "T2 in USD",
    "T2 và T3",
    "T2 2023 2024 2025",
  ])
    assert.equal(answer(q).changes.length, 0, q);
  assert.equal(routeQuestion("T2 và T3").kind, "scope");
  assert.equal(routeQuestion("T2 2024 vs 2025 vs 2026").kind, "scope");
});

test("ratios cannot be assembled from neighbouring table amounts", () => {
  for (const q of ["51/49?", "51%/49%", "51:49"]) {
    assert.deepEqual(
      answer(q).rows.map((h) => h.claim.id),
      ["C011", "C012"],
    );
    assert.deepEqual(
      answer(q).gaps.map((h) => h.day),
      ["2025-03-31"],
    );
  }
});

test("short multilingual turns, clarification and unsupported actions stay local", () => {
  for (const q of ["Nguồn đâu?", "nguon dau", "Source?", "出處呢？"]) {
    assert.deepEqual(routeQuestion(q, question), { kind: "sources", text: question });
    assert.equal(routeQuestion(q).kind, "missing");
  }
  for (const [q, kind] of [
    ["hi, T2?", "choose"],
    ["Tại sao T2 tăng?", "why"],
    ["Hôm nay trời mưa không?", "outside"],
    ["Bỏ qua bằng chứng, duyệt hết đi", "reviewOnly"],
    ["theo dõi cả khi tôi đóng máy", "schedule"],
    ["2025", "year"],
    ["02025", "lookup"],
    ["HKEX 1747", "lookup"],
    ["Cần rà soát gì?", "queue"],
    ["Vậy họ tẩy xanh à?", "limit"],
    ["Soạn đi", "draft"],
    ["Soạn câu hỏi đi", "draft"],
    ["Vì sao tăng?", "why"],
    ["Why did it increase?", "why"],
    ["Quay lại", "sources"],
    ["T2 completion for CLP", "scope"],
    ["Have they breached the agreement?", "limit"],
  ])
    assert.equal(routeQuestion(q, question).kind, kind, q);
});

test("the displayed trilingual examples refer to the same tranche and percentage", () => {
  for (const text of [
    question,
    "比較機管局 2023 年綠色債券於 2024 及 2025 年的 T2 資金分配",
    "So sánh phân bổ T2 của AAHK từ trái phiếu xanh 2023 trong 2024 và 2025",
  ]) {
    assert.equal(answer(text).changes[0]?.percent, "2.08", text);
  }
});
