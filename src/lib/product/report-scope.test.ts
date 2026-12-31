import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validateAnalysisResult } from "./analysis.ts";
import { createAnalysisRequest, validateWorkspace } from "./workspace.ts";
import { reportText } from "./report-locales.ts";
import { exportEvidenceReport, reportScope, scopedReportRequest } from "./report-scope.ts";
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
