import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { routeQuestion } from "./conversation.ts";
import { kpiSummary, monitoringSummary } from "./monitoring-summary.ts";
import { fictionalCase, type Entry } from "./monitoring.ts";
import type { Comparison } from "./comparisons.ts";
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

test("status questions use saved checks and preserve limits on verdicts and automatic runs", () => {
  for (const q of [
    "Hôm nay có cảnh báo mới gì?",
    "Có gì mới?",
    "What changed overnight?",
    "Any new alerts?",
    "今日有甚麼新警示？",
    "今天有新警報嗎？",
    "Which alerts are new?",
    "Which alerts are new overnight?",
    "What alerts are new today?",
    "Are any alerts new?",
    "Which alerts are new since yesterday?",
    "Which alerts came in overnight?",
    "Những cảnh báo nào là mới?",
  ]) {
    assert.equal(routeQuestion(q, question).kind, "alerts", q);
    assert.notEqual(routeQuestion(q, question, true).kind, "alerts", q);
  }
  for (const q of ["Any overdue KPIs?", "KPI nào quá hạn?", "有逾期的關鍵績效指標嗎？"]) assert.equal(routeQuestion(q).kind, "kpi", q);
  assert.equal(routeQuestion("Tôi cần xem gì trước?").kind, "queue");
  assert.notEqual(routeQuestion("Any new alerts for CLP?").kind, "alerts");
  assert.equal(routeQuestion("Any overdue KPIs in breach?").kind, "limit");
});

test("service and coverage questions route to their own local replies", () => {
  for (const q of [
    "Is the background monitoring service running?",
    "Service status",
    "Any source failures?",
    "What failed overnight?",
    "What failed today?",
    "Which checks failed overnight?",
    "Did any source check fail overnight?",
    "Were there any failures overnight?",
    "Dịch vụ giám sát nền có chạy không?",
    "Lỗi dịch vụ?",
    "背景服務狀態",
  ])
    assert.equal(routeQuestion(q, question).kind, "service", q);
  assert.notEqual(routeQuestion("What should I review first?", question).kind, "service");
  assert.equal(routeQuestion("What should I review first?").kind, "queue");
  assert.equal(routeQuestion("What alerts are new for CLP?").kind, "outside");
  assert.equal(routeQuestion("Which alerts are in breach?").kind, "limit");
  for (const q of [
    "Which assets are unchecked?",
    "Assets not yet checked",
    "Chưa kiểm tra tài sản nào?",
    "哪些資產未檢查？",
  ])
    assert.equal(routeQuestion(q).kind, "coverage", q);
  assert.equal(routeQuestion("background monitoring").kind, "schedule");
  assert.equal(routeQuestion("背景監察").kind, "schedule");
  assert.notEqual(routeQuestion("service status", question, true).kind, "service");
  assert.notEqual(routeQuestion("service status", question, true).kind, "coverage");
});

test("effective YES alerts precede review items and stale or incompatible comparisons give no counts", () => {
  const run:Comparison = {at:"2027-01-01T00:00:00Z",date:"2025-12-31",source:"file",documents:5,claims:16,stale:false,
    result:JSON.parse(readFileSync(new URL("../../../public/pilot/analysis_result_dev.json",import.meta.url),"utf8"))};
  const get = (result:Comparison, cutoff="2025-12-31")=>monitoringSummary(data,data.claims,cutoff,result);
  assert.equal(get(run).updates.length,3);
  assert.equal(get(run).reviews.length,1);
  assert.equal(get(run).flags.length,0);
  const last = {...run.result.findings[0],id:"F-G6-last",alertDecision:"YES" as const};
  run.result.findings.push(last);
  assert.equal(get(run).active[0],last);
  assert.equal(run.result.findings.at(-1),last);
  assert.equal(get(run,"2024-09-01").current,undefined);
  assert.equal(get({...run,stale:true}).active.length,0);
  assert.equal(get({...run,date:undefined},"").current,undefined);
  assert.equal(monitoringSummary(data,[],"2025-12-31",run).active.length,0);
});

test("loan observations use their own date, skip fictional records and withhold future actuals", () => {
  const demo=fictionalCase("en");
  const record = demo.find(e=>e.record.kind==="sll")!.record;
  assert.ok(record.kind==="sll");
  const entry:Entry={id:"test",origin:"manual",record:{...record,direction:"max",target:1,actual:{value:2,published:"2025-01-02",source:"A",url:""}}};
  assert.equal(kpiSummary(demo,"2026-01-01").total,0);
  assert.equal(kpiSummary([entry],"2023-12-01").total,0);
  assert.equal(kpiSummary([entry],"2024-12-30").upcoming,1);
  assert.equal(kpiSummary([entry],"2025-01-01").missing,1);
  assert.equal(kpiSummary([entry],"2025-01-02").outside,1);
});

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
