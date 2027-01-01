import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validateAnalysisResult } from "./analysis.ts";
import { createAnalysisRequest, validateWorkspace } from "./workspace.ts";
import { reportText } from "./report-locales.ts";
import { reportBrief, reportBriefMarkdown } from "./report-brief.ts";
import { workspaceReconciliation } from "./reconcile.ts";
import { decisionAppendix, exportEvidenceReport, reportScope, scopedReportRequest } from "./report-scope.ts";
import { assembleReport, reportPassages, validateGeneratedReport, validateReportDraft } from "./report-audit.ts";
import { selectedDraft, selectionMessages } from "./report-selection.ts";
import { buildReportMessages, reportRequestSchema, validateReportOutput } from "./report.ts";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../../../public/pilot/${name}.json`, import.meta.url), "utf8"));
const dev = validateWorkspace(fixture("workspace.dev"));
const latest = "2025-12-31";
function replay(cutoff = latest) {
  const input = createAnalysisRequest(dev, cutoff);
  const file = cutoff === latest ? "analysis_result_dev" : `analysis_result_dev_${cutoff}`;
  return { result: validateAnalysisResult(fixture(file), input.workspace), source: "file", cutoff, stale: false };
}
const requestFor = (scope: ReturnType<typeof reportScope>) => scopedReportRequest(dev, new Map(), scope, "Test", "en");
const page6 = "[Doc: Sustainable Finance Transactions Annual Report 2024/25, p.6]";
const page10 = page6.replace("p.6", "p.10");
const draft = `- Reported fact: “Total 7,850 million” ${page6}.`;

test('report and API require a citation from each compared claim', () => {
  const graph = replay();
  const request = requestFor(reportScope(dev,dev.claims,latest,null,graph));
  const id = 'F-R2-B001';
  graph.result.findings.find(f=>f.id===id)!.evidenceIds = ['EV005'];
  request.analysis!.findings.find(f=>f.findingId===id)!.evidenceIds = ['EV005'];
  assert.equal(reportRequestSchema.safeParse(request).success,false);
  const scope = reportScope(dev,dev.claims,latest,null,graph);
  assert.equal(scope.state,'partial');
  assert.ok(!scope.findings.some(f=>f.id===id));
});

test('decision history stays local and follows the selected evidence and reason, even after a later decision', () => {
  const w=structuredClone(dev);
  const graph=replay();
  const row=graph.result.findings.find(f=>f.id==='F-R2-B001')!;
  const base={id:'old',claimId:'C005',reviewedAt:'2026-01-01T12:00:00Z',decision:'SUPPORTED' as const,reason:'prior local note'};
  w.reviews.push(base,{...base,id:'new',reviewedAt:'2026-02-01T00:00:00Z',decision:'OUTDATED',reason:'legacy change'},
    {...base,id:'other',claimId:'C001',reason:'excluded note'},
    {...base,id:'wrong',findingId:row.id,findingReason:'old basis',reason:'other basis'},
    {...base,id:'direct',findingId:row.id,findingReason:row.reason,reason:'direct note'});
  const scope=reportScope(w,w.claims,latest,['C005','C006'],graph);
  for(const locale of ['en','vi','zh'] as const){
    const history=decisionAppendix(w,scope,locale);
    assert.match(history,/prior local note[\s\S]*OUTDATED[\s\S]*direct note/);
    assert.doesNotMatch(history,/excluded note|other basis/);
    assert.ok(exportEvidenceReport(w,new Map(),scope,locale).endsWith(history));
    assert.doesNotMatch(JSON.stringify(scopedReportRequest(w,new Map(),scope,'Report',locale)),/prior local note|excluded note|other basis/);
    assert.doesNotMatch(decisionAppendix(w,reportScope(w,w.claims,latest,['C005'],graph),locale),/direct note/);
  }
});

test("v6 includes the selected instrument, all statements and verbatim evidence independently of passage ranking", () => {
  const scope = reportScope(dev, dev.claims, latest, null, replay());
  const request = reportRequestSchema.parse(requestFor(scope));
  const report = assembleReport(request, draft);
  assert.ok(validateGeneratedReport(report, request).ok);
  for (const text of [report, exportEvidenceReport(dev, new Map(), scope, "en")]) {
    assert.match(text, /Airport Authority.*Green Bond 2023.*US00946AAG94 \/ USY000AKAF44/);
    assert.doesNotMatch(text, /CHUA_DU|Giữ |của B001|Effective status|→ effective|-2\.3%/);
    assert.match(text, /-2\.29%/);
    for (const item of dev.evidence) assert.ok(text.includes(item.quote.replace(/\s+/g," ")) || text.includes(item.quote));
    for (const claim of dev.claims) assert.ok(text.includes(claim.text));
  }
  for (const field of ["US00946AAG94", "Refinancing 49%", "17,500 tonnes", dev.claims[1].text]) {
    assert.equal(validateGeneratedReport(report.replace(field,"altered"), request).ok, false);
  }
  const isolated = requestFor(reportScope(dev, dev.claims, latest, ["C002"], replay()));
  assert.doesNotMatch(assembleReport(isolated, draft), /New financing 51%|Refinancing 49%|17,100/);
});

test("a second no-alert comparison links back to R3 only with the same observations; decisions remain separate", () => {
  const graph = replay();
  graph.result.findings.push({...graph.result.findings[2], id:"F-G9-B001-1", claimIds:["C008","C010"], evidenceIds:["EV008","EV010"], reason:"Independent calculation"});
  const request = requestFor(reportScope(dev, dev.claims, latest, null, graph));
  const report = assembleReport(request, draft);
  assert.match(report, /F-G9-B001-1[\s\S]*Same observations as F-R3-B001/);
  assert.equal(report.match(/-2\.29%/g)?.length, 1);
  assert.equal(report.match(/#### `F-/g)?.length, 5);
  const row = request.analysis!.findings.at(-1)!;
  row.alertDecision = "NEEDS_REVIEW";
  assert.match(assembleReport(request, draft), /Independent calculation/);
  row.alertDecision = "NO";
  row.evidenceIds[0] = "EV002";
  assert.match(assembleReport(request, draft), /Independent calculation/);
});

for (const [date, claimCount, findingCount] of [
  ["2023-01-15", 2, 0], ["2024-09-01", 9, 1], [latest, 16, 4],
] as const) {
  test(`report ${date} matches the graph replay: ${claimCount} claims / ${findingCount} findings`, () => {
    const graph = replay(date);
    const scope = reportScope(dev, dev.claims, date, null, graph);
    const request = reportRequestSchema.parse(requestFor(scope));
    assert.equal(request.findings.length, claimCount);
    assert.equal(request.analysis?.asOfDate, date);
    assert.equal(request.analysis?.requestId, graph.result.requestId);
    assert.equal(request.analysis?.findings.length, findingCount);
    assert.equal(scope.state, findingCount ? "attached" : "zero");
    const input = createAnalysisRequest(dev, date).workspace;
    assert.deepEqual(request.findings.map((claim) => claim.claimId), input.claims.map((claim) => claim.id));
    const refs = new Set(input.evidence.map((item) => item.id));
    for (const row of request.findings.flatMap((claim) => claim.evidence)) {
      assert.ok(row.evidenceId && refs.has(row.evidenceId));
      assert.ok(row.publicationDate && row.publicationDate <= date);
    }
    const local = exportEvidenceReport(dev, new Map(), scope, "en");
    assert.equal(local.match(/^- Claim: /gm)?.length, claimCount);
    assert.equal(local.match(/^- F-R/gm)?.length ?? 0, findingCount);
    assert.ok(local.includes(reportText.en[scope.state]));
    assert.doesNotMatch(local, /No automated graph analysis has been run/);
    assert.ok(buildReportMessages(request)[1].content.includes(reportText.en[scope.state]));
  });
}

test("stale, absent and different-date runs are omitted explicitly even with identical eligible sources", () => {
  const graph = replay();
  for (const [date, run, state] of [
    ["2023-01-15", graph, "date-mismatch"], ["2025-12-30", graph, "date-mismatch"],
    [null, graph, "date-mismatch"], [latest, { ...graph, stale: true }, "stale"], [latest, null, "no-analysis"],
  ] as const) {
    const scope = reportScope(dev, dev.claims, date, dev.claims.map((row) => row.id), run);
    const request = requestFor(scope);
    assert.equal(scope.state, state);
    assert.equal(request.analysisOmission, state);
    assert.equal("analysis" in request, false);
    assert.equal(scope.findings.length, 0);
    assert.equal(request.findings.length, date === "2023-01-15" ? 2 : 16);
    for (const text of [buildReportMessages(request)[1].content, exportEvidenceReport(dev, new Map(), scope, "en")]) {
      assert.ok(text.includes(reportText.en[state]));
      assert.doesNotMatch(text, /has not been run|F-R[1-4]-B001|run-dev-replay/);
    }
  }
});

test("a partial comparison never leaks unrelated claims, graph reasons or decisions", () => {
  const graph = replay();
  const scope = reportScope(dev, dev.claims, latest, ["C005", "C006", "C001"], graph);
  assert.equal(scope.state, "partial");
  assert.deepEqual(scope.findings.map((row) => row.id), ["F-R2-B001"]);
  const filtered = reportScope(dev, dev.claims.filter((row) => row.id !== "C006"), latest, ["C005", "C006"], graph);
  const request = requestFor(filtered);
  assert.equal(filtered.state, "no-match");
  assert.equal(request.analysis?.totalFindings, 4);
  assert.deepEqual(request.analysis?.findings, []);
  assert.equal(request.findings.length, 1);
  assert.doesNotMatch(JSON.stringify(request), /C006|EV006|F-R2-B001/);
  const local = exportEvidenceReport(dev, new Map(), filtered, "en");
  assert.ok(local.includes(reportText.en["no-match"]));
  assert.doesNotMatch(local, /C006|EV006|F-R2-B001|returned no findings/);
  assert.ok(buildReportMessages(request)[1].content.includes(reportText.en["no-match"]));
});

test("the live brief opens both Markdown reports, with cited changes and the financing question first", () => {
  const scope = reportScope(dev, dev.claims, latest, null, replay());
  const reconciliation = workspaceReconciliation(dev);
  for (const [locale, title, followUp, date, amounts, estimates] of [
    ["en", "Exception summary", "ask the issuer", "2025-03-31", "6,051 → 6,177 HK$ million", "17,500 → 17,100 tCO₂e/year"],
    ["vi", "Tóm tắt ngoại lệ", "đề nghị tổ chức phát hành", "31/03/2025", "6.051 → 6.177 triệu HK$", "17.500 → 17.100 tCO₂e/năm"],
    ["zh", "例外事項摘要", "向發行人索取", "2025-03-31", "6,051 → 6,177 百萬港元", "17,500 → 17,100 tCO₂e/年"],
  ] as const) {
    const request = scopedReportRequest(dev, reconciliation, scope, "Review", locale);
    const { heading, items } = reportBrief(request);
    assert.equal(heading, title);
    assert.equal(items.length, 3);
    assert.ok(items[0].text.includes(followUp) && items[0].text.includes(date));
    assert.ok(items[1].text.includes(amounts) && items[1].text.includes("T2 Concourse"));
    assert.ok(items[2].text.includes(estimates));
    const brief = reportBriefMarkdown(request);
    const generated = assembleReport(reportRequestSchema.parse(request), reportPassages(request)[0].line);
    const local = exportEvidenceReport(dev, reconciliation, scope, locale);
    assert.ok(generated.split(`## ${reportText[locale].highlights}`)[0].includes(brief));
    assert.ok(local.split("- Claim:")[0].includes(brief));
    assert.equal(validateGeneratedReport(generated, request).ok, true);
    for (const token of [title, followUp, date, amounts, estimates, items[0].detail]) {
      assert.equal(validateGeneratedReport(generated.replace(token, "invented"), request).ok, false);
    }
  }
});

test("the brief drops ungrounded endpoints and dates even if engine text, metadata or notes provide them", () => {
  const request = requestFor(reportScope(dev, dev.claims, latest, null, replay()));
  for (const row of request.analysis!.findings) {
    row.reason = "Private 77777 on 2029-03-31";
    row.nextAction = "Private 88888";
    row.reviewReason = "Private 99999";
  }
  request.findings.find((c) => c.claimId === "C001")!.evidence[0].quote = "This issuance was fully allocated.";
  for (const change of [
    (r: typeof request) => { r.findings[4].valueRaw = "51"; r.findings[7].valueRaw = "500"; },
    (r: typeof request) => { r.findings[4].unit = "USD million"; r.findings[7].basis = "REPORTED_ACTUAL"; },
    (r: typeof request) => { r.findings[4].scopeDescription = "Elsewhere"; r.findings[7].evidence[0].quote = "17,500 kgCO2e"; },
    (r: typeof request) => { r.findings[4].evidence[0].quote = "2022 Green Bond: HK$6,051 million"; r.findings[7].evidence[0].publicationDate = null; },
    (r: typeof request) => { for (const row of r.analysis!.findings) row.evidenceIds = []; },
  ]) {
    const input = structuredClone(request);
    change(input);
    const brief = reportBriefMarkdown(input);
    assert.match(brief, /ask the issuer/);
    assert.doesNotMatch(brief, /→|2025-03-31|Private|2029|77777|88888|99999/);
  }
});

test("reviewed findings retain the machine proposal without repeating a closed action", () => {
  const request = requestFor(reportScope(dev, dev.claims, latest, null, replay()));
  const [first, , , last] = request.analysis!.findings;
  Object.assign(last, { reviewDecision: "SUPPORTED", effectiveStatus: "SUPPORTED", effectiveAlertDecision: "NO" });
  Object.assign(first, { reviewDecision: "UNVERIFIED", effectiveStatus: "UNVERIFIED", effectiveAlertDecision: "NEEDS_REVIEW" });
  const { lead, items } = reportBrief(reportRequestSchema.parse(request));
  assert.match(lead, /2 pending/);
  assert.match(items[0].detail, /Machine: no alert proposed · Human review: unverified/);
  assert.match(items[1].detail, /Machine: review requested · Human review: supported/);
  assert.doesNotMatch(items[1].text, /ask the issuer/);
});

test("scope omissions, zero results and partial evidence remain distinct in the brief", () => {
  const run = replay();
  for (const scope of [
    reportScope(dev, dev.claims, latest, null, null),
    reportScope(dev, dev.claims, latest, null, { ...run, stale: true }),
    reportScope(dev, dev.claims, null, null, run),
    reportScope(dev, dev.claims, latest, ["C005"], run),
    reportScope(dev, dev.claims, "2023-01-15", null, replay("2023-01-15")),
  ]) {
    const brief = reportBrief(requestFor(scope));
    assert.ok(brief.lead.includes(reportText.en[scope.state]));
    assert.deepEqual(brief.items, []);
    assert.doesNotMatch(brief.lead, /pending|decisions recorded/);
  }
  const partial = requestFor(reportScope(dev, dev.claims, latest, ["C005", "C006"], run));
  const brief = reportBriefMarkdown(partial);
  assert.ok(brief.includes(reportText.en.partial));
  assert.match(brief, /6,051 → 6,177/);
  assert.doesNotMatch(brief, /F-R[134]|17,500|financing|4 pending/);
});

test("same-period discrepancies ask for reconciliation and unknown rules never inject prose", () => {
  const request = requestFor(reportScope(dev, dev.claims, latest, null, replay()));
  const row = request.analysis!.findings[3];
  Object.assign(row, { rule: "G6", findingId: "F-G6-B001", reason: "unsupported 77777" });
  assert.match(reportBrief(request).items[0].text, /table headings, scope and calculation methods/);
  Object.assign(row, { rule: "__proto__", findingId: "unknown\n# unsupported 77777" });
  assert.match(reportBrief(request).items[0].text, /cited pages/);
  assert.doesNotMatch(reportBriefMarkdown(request), /77777|unsupported|__proto__/);
});

test("publication is inclusive; unknown dates and broken evidence links cannot enter replay", () => {
  const workspace = structuredClone(dev);
  const claim = workspace.claims[0];
  const doc = workspace.documents.find((row) => row.id === claim.documentId)!;
  doc.publicationDate = latest;
  const count = (cutoff: string | null) => reportScope(workspace, [claim], cutoff, null, null).selected.length;
  assert.equal(count(latest), 1);
  assert.equal(count("2025-12-30"), 0);
  doc.publicationDate = null;
  assert.equal(count(latest), 0);
  assert.equal(count(null), 1);
  claim.evidenceIds.push("missing");
  assert.equal(count(null), 0);
});

test("API rejects out-of-scope sources, inconsistent dates, invented references and inconsistent decisions", () => {
  const request = requestFor(reportScope(dev, dev.claims, latest, null, replay()));
  for (const change of [
    (r: typeof request) => { r.findings[0].evidence[0].publicationDate = null; },
    (r: typeof request) => { r.findings[0].evidence[0].publicationDate = "2026-01-01"; },
    (r: typeof request) => { r.analysis!.asOfDate = null; },
    (r: typeof request) => { r.analysisOmission = "stale"; },
    (r: typeof request) => { r.analysis!.totalFindings = 0; },
    (r: typeof request) => { r.analysis!.findings[0].claimIds.push("outside"); },
    (r: typeof request) => { r.analysis!.findings[0].evidenceIds.push("EV010"); },
    (r: typeof request) => { r.analysis!.findings[0].effectiveStatus = "CONTRADICTED"; },
  ]) {
    const input = structuredClone(request);
    change(input);
    assert.equal(reportRequestSchema.safeParse(input).success, false, String(change));
  }
});

test("the decision log covers every claim and finding even when the writer mentions just one", () => {
  const graph = replay();
  const workspace = structuredClone(dev);
  const row = graph.result.findings.at(-1)!;
  workspace.reviews.push({
    id: "review", claimId: row.claimIds[0], findingId: row.id, findingReason: row.reason,
    decision: "SUPPORTED", reason: "Reviewed the ratio.", reviewedAt: "2026-01-01T00:00:00Z",
  });
  const scope = reportScope(workspace, workspace.claims, latest, null, graph);
  const request = scopedReportRequest(workspace, new Map(), scope, "Disclosure review", "en");
  const wire = reportRequestSchema.parse(JSON.parse(JSON.stringify(request)));
  assert.equal(validateReportDraft(draft, wire).ok, true);
  const report = assembleReport(wire, draft);
  assert.equal(validateGeneratedReport(report, request).ok, true);
  for (const claim of dev.claims) assert.ok(report.includes(claim.id));
  for (const finding of graph.result.findings) assert.ok(report.includes(finding.id));
  assert.match(report, /UNVERIFIED\/NEEDS_REVIEW/);
  assert.match(report, /Effective status \/ alert: .*SUPPORTED\/NO/);
  assert.match(report, /Reviewed the ratio/);
  assert.match(report, /PENDING \(not verified\)/);
  assert.equal(request.findings.find((claim) => claim.claimId === row.claimIds[0])?.reviewDecision, null);
  for (const corrupt of [draft, report.replace(row.id, ""), report.replace("Reviewed the ratio.", "Changed."), report.replace("7,850", "8,888")]) {
    assert.equal(validateGeneratedReport(corrupt, request).ok, false);
  }
});

test("figures belong to each sentence's quoted pages, never another sentence, metadata, review or graph", () => {
  const request = requestFor(reportScope(dev, dev.claims, latest, null, replay()));
  request.findings[0].reviewReason = "8888";
  request.findings[0].valueRaw = "9999";
  const check = (text: string) => validateReportOutput(text, request.findings, request.analysis).ok;
  for (const text of [
    `Total 7,850 ${page10}.`, `Total 17,100 ${page6}.`, `Total 6 ${page6}.`, `Total 8888 ${page6}.`,
    `Total 9999 ${page6}.`, `Total 126 ${page10}.`, `Total 850 ${page6}.`, `Total -7850 ${page6}.`,
    `Total 2 ${page10}.`, `Total 7,850 ${page6.replace("2024/25", "2023/24")}.`,
    `Total 7850% ${page6}.`, `Total 7,850. Other ${page6}.`, `總額7850。資料${page6}。`,
    `- Total 7850\n${page6}`, `# 7850\n${page6}`, `| 7850 | ${page6} |`, `Total 7,850 ${page10}. Other ${page6}.`,
  ]) assert.equal(check(text), false, text);
  assert.equal(check(`Total 7850 ${page6}. Estimate 17,100 ${page10}.`), true);
  assert.equal(check(`Estimate 17,100 tonnes of CO₂e ${page10}.`), true);
  assert.equal(check(`Total 7850 and estimate 17,100 ${page6.replace("p.6", "p.6, p.10")}.`), true);
});

test("the audited writer requires explicit citations even in caveats and verifies each localized log", () => {
  const scope = reportScope(dev, dev.claims, latest, null, replay());
  for (const locale of ["en", "vi", "zh"] as const) {
    const request = scopedReportRequest(dev, new Map(), scope, "Review", locale);
    const excerpt = reportPassages(request).find((row) => row.quote === "Total 7,850 million")!;
    const output = assembleReport(request, excerpt.line);
    assert.equal(validateGeneratedReport(output, request).ok, true);
    assert.ok(output.includes(reportText[locale].replay));
    assert.ok(output.includes(reportText[locale].audit));
    assert.equal(validateReportDraft(`${excerpt.line}\n- Uncited caveat.`, request).ok, false);
    assert.equal(validateReportDraft(`${excerpt.line}\n- Total 8888 (supplied scope) ${page6}.`, request).ok, false);
  }
});

test("a model cannot invent graph or human verdicts even with valid citations", () => {
  const request = requestFor(reportScope(dev, dev.claims, latest, null, replay()));
  for (const text of [
    "The issuer complies", "No findings; the issuer committed fraud", "This is SUPPORTED", "Analysis has not been run",
    "There are no findings", "Investors should buy", "Tổ chức đã tuân thủ", "Đã xác minh", "發行人合規", "已核實",
  ]) assert.equal(validateReportDraft(`- ${text} ${page6}.`, request).ok, false, text);
});

test("all report locales distinguish scope states and claim counts", () => {
  for (const labels of Object.values(reportText)) {
    assert.equal(new Set([labels.zero, labels.stale, labels["no-analysis"], labels["no-match"], labels["date-mismatch"], labels.partial, labels.attached]).size, 7);
    assert.ok(labels.selection(2, 9).includes(labels.claims));
  }
  assert.equal(reportText.en.selection(16, 16), "Claims · 16 of 16 selected");
  assert.match(reportText.en.generated(1, 1), /1 claim with 1 finding\./);
});

test("provider and repair prompts contain only opaque ordinals, basis and eligible source excerpts", () => {
  const request = requestFor(reportScope(dev, dev.claims, latest, null, replay()));
  request.title = "PRIVATE TITLE";
  const first = request.findings[0];
  first.reviewDecision = "UNVERIFIED";
  first.reviewReason = "PRIVATE HUMAN NOTE";
  first.text = "PRIVATE CLAIM";
  first.scopeDescription = "PRIVATE SCOPE";
  first.instrument = { issuer:"PRIVATE ISSUER", name:"PRIVATE BOND", isin:"PRIVATE ID", confirmed:false };
  first.uncertainty = { kind: "PRIVATE", reason: "PRIVATE NOTE" };
  first.reconciliation = [{ code: "PRIVATE", severity: "REVIEW", message: "PRIVATE ISSUE" }];
  first.evidence[0].publisher = "PRIVATE PUBLISHER";
  request.analysis!.findings[0].reviewReason = "PRIVATE DECISION";
  request.analysis!.findings[0].reason = "PRIVATE GRAPH";
  request.findings[1].evidence[0].publicationDate = "2026-01-01";
  request.findings[2].evidence[0].publicationDate = null;
  const passages = reportPassages(request);
  for (const repair of [false, true]) {
    const messages = selectionMessages(passages, repair);
    assert.equal(messages.length, 2);
    const content = messages[1].content;
    assert.doesNotMatch(content, /PRIVATE|UNVERIFIED|F-R1|run-dev-replay|Sustainable Finance Transactions Annual Report/);
    assert.ok(content.includes(first.evidence[0].quote.slice(0, -1)));
    assert.ok(!content.includes(request.findings[1].evidence[0].quote));
    assert.ok(!content.includes(request.findings[2].evidence[0].quote.slice(0, -1)));
    assert.deepEqual(JSON.parse(content), passages.map(({ id, basis, quote }) => ({ id, basis, quote })));
  }
});

test("only distinct in-range model choices can generate a report; the repair may choose one", () => {
  const request = requestFor(reportScope(dev, dev.claims, latest, null, replay()));
  const passages = reportPassages(request);
  for (const bad of ["", "not JSON", "{}", '{"selected":[],"extra":true}', '{"selected":[1],"extra":"verdict"}',
    '{"selected":[1,1]}', '{"selected":["1"]}', '{"selected":[0]}', '{"selected":[1.5]}',
    '{"selected":[1,2,3,4,5,6,7]}', '{"selected":[1,9999]}', '{"selected":[1]} extra']) {
    assert.equal(selectedDraft(bad, passages), null, bad);
    assert.equal(selectedDraft(bad, passages, true), null, bad);
  }
  assert.equal(selectedDraft('{"selected":[2,1]}', passages), `${passages[1].line}\n${passages[0].line}`);
  assert.equal(selectedDraft('{"selected":[2,1]}', passages, true), null);
  assert.equal(selectedDraft('{"selected":[2]}', passages, true), draft);
  assert.equal(selectedDraft('{"selected":[1]}', []), null);
});

test("full source wording, basis and page are checked even for a matching number or a figureless statement", () => {
  const request = requestFor(reportScope(dev, dev.claims, latest, null, replay()));
  const passages = reportPassages(request);
  const output = assembleReport(request, passages[0].line + "\n" + draft);
  assert.ok(validateGeneratedReport(output, request).ok);
  for (const altered of [
    output.replace("fully allocated", "never allocated"), output.replace("Total 7,850", "Refunded 7,850"),
    output.replace("Reported fact", "Estimate"), output.replace(page6, page10), output.replace(draft, draft + "\n" + draft),
  ]) assert.equal(validateGeneratedReport(altered, request).ok, false);
  const single = requestFor(reportScope(dev, dev.claims, latest, ["C001"], null));
  single.findings[0].evidence[0].quote = "This bond is fully compliant.";
  assert.deepEqual(reportPassages(single), []);
});
