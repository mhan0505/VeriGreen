import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";
import { agentCopy } from "../../components/product/agent-copy.ts";
import { cycleAudit, runFeedbackCycle, type AgentProgress } from "./agent-cycle.ts";
import { agentRequest, availableTools, parsePlannerOutput, plannerMessages, type AgentRequest } from "./agent-plan.ts";
import { agentAttemptText, agentReasonText } from "./agent-reasons.ts";
import { agentWorkspace, currentFindings, draftBasis, inspectEvidence, searchSources } from "./agent-tools.ts";
import type { AnalysisResult } from "./contracts.ts";
import { fileProvider, httpProvider } from "./provider.ts";
import type { AnalysisRecord } from "./storage.ts";
import { createAnalysisRequest, validateWorkspace } from "./workspace.ts";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../../public/pilot/${name}.json`, import.meta.url), "utf8"));
const workspace = validateWorkspace(read("workspace.dev"));
const objective = agentCopy("en").goal;
const replayDate = "2025-12-31";
const request = { objective, replayDate, inventory: { documents: 5, claims: 16, evidence: 16 } };
const reply = (tool: string) => ({ model: "test", steps: [{ tool }] });

function fixture(date = replayDate) {
  const result: AnalysisResult = read(`analysis_result_dev${date === replayDate ? "" : `_${date}`}`);
  const row: AnalysisRecord = {
    resultId: "new-id", requestId: result.requestId, result, source: "file", inputHash: "hash", asOfDate: date, at: "2027-01-01T00:00:00Z",
  };
  const summary = {
    savedId: row.resultId, requestId: row.requestId, source: row.source, findings: result.findings.length,
    needsReview: result.findings.filter((f) => f.alertDecision === "NEEDS_REVIEW").length, engineVersion: null,
  };
  return { row, summary, workspace, objective, replayDate: date, readAnalyses: async () => [row], compare: async () => summary };
}

test("preview compatibility preserves an evidence-only model plan without injecting steps", () => {
  const preview = { summary: "Check only evidence", steps: [{ tool: "evidence_check", reason: "Requested check" }] };
  assert.deepEqual(parsePlannerOutput(request, JSON.stringify(preview)), preview);
  assert.equal(parsePlannerOutput({ ...request, observations: [] }, JSON.stringify(preview)), null);
  const feedback = { ...request, observations: [] };
  assert.equal(parsePlannerOutput(feedback, '{"tool":"approve"}'), null);
  assert.equal(parsePlannerOutput(feedback, '{"tool":"draft_followup"}'), null);
  assert.equal(parsePlannerOutput(feedback, 'invalid'), null);
  const input = '{"tool":"evidence_check","findings":["fake"],"reason":"approved"}';
  const plan = parsePlannerOutput(feedback, input);
  assert.equal(plan?.steps.length, 1);
  assert.equal(plan.steps[0].tool, "evidence_check");
  assert.doesNotMatch(JSON.stringify(plan), /fake|approved/);
});

test("the planner sees the objective and prior aggregate checks only, and cannot rerun a check", () => {
  const check = inspectEvidence(workspace).observation;
  const input = agentRequest.parse({ ...request, observations: [check] });
  assert.equal(parsePlannerOutput(input, '{"tool":"evidence_check"}'), null);
  const message = JSON.parse(plannerMessages(input)[1].content);
  assert.equal(message.objective, objective);
  assert.deepEqual(message.observations, [check]);
  assert.ok(!message.availableTools.evidence_check && !message.availableTools.draft_followup);
  assert.ok(message.availableTools.temporal_compare && message.availableTools.human_handoff);
  assert.equal(agentRequest.safeParse({ ...input, observations: [{ ...check, quote: "private" }] }).success, false);
  assert.equal(agentRequest.safeParse({ ...input, inventory: { ...input.inventory, issuer: "private" } }).success, false);
  assert.equal(agentRequest.safeParse({ ...input, observations: Array(6).fill(check) }).success, false);
});

test("reason codes are scoped to the tool and earlier observations, with server-controlled attribution", () => {
  const initial = { ...request, observations: [] };
  const input = agentRequest.parse({ ...request, observations: [
    { tool: "evidence_check", reviewIssues: 2, periodIssues: 1, affectedClaims: 1 },
    { tool: "temporal_compare", source: "file", needsReview: 1, findings: 2, draftable: 1 },
  ] });
  const codes = JSON.parse(plannerMessages(input)[1].content).availableReasonCodes;
  assert.deepEqual(codes.source_search, ["trace_flagged_finding", "clarify_period", "locate_pages"]);
  assert.deepEqual(codes.human_handoff, ["review_findings", "review_evidence", "return_to_reviewer"]);
  assert.equal(codes.temporal_compare, undefined);
  assert.equal(JSON.parse(plannerMessages(request)[1].content).availableReasonCodes, undefined);
  const model = JSON.stringify({ tool: "source_search", reasonCode: "clarify_period", reasonSource: "inferred", reason: "private" });
  assert.deepEqual(parsePlannerOutput(input, model)?.steps[0], {
    tool: "source_search", reasonCode: "clarify_period", reasonSource: "model",
  });
  assert.deepEqual(parsePlannerOutput(input, '{"tool":"source_search","reasonSource":"model"}')?.steps[0], {
    tool: "source_search", reasonCode: "trace_flagged_finding", reasonSource: "inferred",
  });
  assert.equal(parsePlannerOutput(initial, model), null);
  for (const reasonCode of ["private", "review_draft", "verify_citations", "no_findings", null]) {
    assert.equal(parsePlannerOutput(input, JSON.stringify({ tool: "human_handoff", reasonCode })), null);
  }
  assert.equal(parsePlannerOutput(initial, '{"tool":"temporal_compare","stop":"unsupported"}'), null);
});

test("untrusted planner replies cannot assert a reason or stop inconsistent with the selected action", async () => {
  let comparisons = 0;
  for (const invalid of [
    { reasonCode: "private" }, { reasonCode: "compare_after_evidence" }, { reasonSource: "model" },
    { reasonCode: "compare_periods", reasonSource: "invented" }, { stop: "unsupported" },
  ]) {
    const result = await runFeedbackCycle({ ...fixture(),
      compare: async () => { comparisons++; return null; },
      decide: async () => ({ model: "test", steps: [{ tool: "temporal_compare", ...invalid }] }),
    });
    assert.equal(result.stop, "invalid");
    assert.equal(result.calls, 1);
    assert.equal(result.steps.length, 1);
    assert.equal(agentReasonText("en", result.steps[0]), "");
  }
  assert.equal(comparisons, 0);
});

test("evidence checks react to changed values and period gaps, respecting the publication cutoff", () => {
  const changed = structuredClone(workspace);
  const claim = changed.claims.find((c) => c.id === "C002")!;
  claim.valueRaw = "999999";
  claim.reportingPeriod = "";
  const checks = inspectEvidence(agentWorkspace(changed, replayDate));
  assert.ok(checks.details.includes("C002 · VALUE_NOT_ON_PAGE"));
  assert.ok(checks.observation.periodIssues > 0);
  assert.deepEqual(checks.pages[0], { documentId: "D003", page: 6 });
  const early = agentWorkspace(changed, "2023-01-15");
  assert.equal(early.claims.length, 2);
  assert.equal(inspectEvidence(early).observation.reviewIssues, 0);
  assert.equal(searchSources(early, "find the carboncreditxyz schedule").pages.length, 0);
});

test("source search reaches uncited pages, ranks the later refinancing note and excludes later reports from replay", () => {
  const { row } = fixture();
  const basis = draftBasis(workspace, row.result.findings.find((f) => f.alertDecision === "NEEDS_REVIEW")!)!;
  const hits = searchSources(workspace, objective, basis);
  assert.equal(hits.observation.pagesSearched, 96);
  assert.ok(hits.pages.some((p) => p.documentId === "D003" && p.page === 8 && p.snippet?.includes("earlier")));
  assert.ok(hits.pages.length <= 3);
  const early = searchSources(agentWorkspace(workspace, "2024-09-01"), "Tìm tỷ lệ tái tài trợ");
  assert.ok(early.pages.length && early.pages.every((p) => p.documentId !== "D003"));
});

test("only the exact saved graph snapshot and currently flagged citations can support a draft", () => {
  const { row, summary } = fixture();
  assert.equal(currentFindings(workspace, replayDate, summary, [{ ...row, resultId: "old-id" }]), null);
  assert.equal(currentFindings(workspace, "2023-01-15", summary, [row]), null);
  const [finding] = currentFindings(workspace, replayDate, summary, [row])!;
  assert.equal(draftBasis(workspace, { ...finding, evidenceIds: [] }), null);
  const reviewed = structuredClone(workspace);
  reviewed.reviews.push({ id: "human", findingId: finding.id, claimId: finding.claimIds[0], decision: "SUPPORTED", reason: "Manual decision", reviewedAt: row.at });
  assert.deepEqual(currentFindings(reviewed, replayDate, summary, [row]), []);
});

test("the same objective branches on validated graph feedback, including a zero-finding replay", async () => {
  const requests: AgentRequest[] = [];
  const decide = async (input: AgentRequest) => {
    requests.push(input);
    const last = input.observations?.at(-1);
    if (!last) return reply("temporal_compare");
    if (last.tool === "temporal_compare" && last.needsReview) return reply("source_search");
    if (last.tool === "source_search" && last.candidatePages) return reply("draft_followup");
    return reply("human_handoff");
  };
  const early = await runFeedbackCycle({ ...fixture("2023-01-15"), decide });
  assert.deepEqual(early.steps.map((s) => s.tool), ["temporal_compare", "human_handoff"]);
  assert.equal(early.ok, true);
  assert.equal(early.cadenceComplete, true);
  assert.equal(early.graph?.findings, 0);
  assert.equal(early.steps.at(-1)?.reasonCode, "no_findings");
  assert.equal(early.inventory.claims, 2);
  assert.equal(availableTools(requests[1]).includes("draft_followup"), false);
  requests.length = 0;
  const states: AgentProgress[] = [];
  const result = await runFeedbackCycle({ ...fixture(), decide, progress: (p) => states.push(p) });
  assert.equal(result.ok, true);
  assert.deepEqual(result.steps.map((s) => s.tool), ["temporal_compare", "source_search", "draft_followup", "human_handoff"]);
  assert.deepEqual(result.steps.map((s) => s.reasonCode), ["compare_periods", "trace_flagged_finding", "question_flagged_finding", "review_draft"]);
  assert.ok(result.steps.every((s) => s.reasonSource === "inferred" && !agentAttemptText("en", s)));
  assert.deepEqual(requests.map((input) => input.observations?.length), [0, 1, 2, 3]);
  assert.ok(states.some((p) => p.steps[0].state === "done" && p.steps[1]?.tool === "planning"));
  assert.equal(result.steps.at(-1)?.state, "waiting");
  assert.equal(result.needsReview, true);
  assert.equal(result.graph?.source, "file");
  assert.equal(result.cadenceComplete, true);
  const audit = cycleAudit("cycle-test", result, true);
  assert.match(audit, /mode=auto .*steps=4 calls=4 stop=review ok=true source=file findings=4 cadenceComplete=true/);
  assert.doesNotMatch(audit, /F-R4|C011|D003|issuer|refinancing|allocation|SFTs/);
  assert.ok(audit.length <= 240);
  assert.doesNotMatch(JSON.stringify(requests), /F-R4|D003|C011|AAHK|run-dev|refinancing|new-id|earlier SFTs/);
  const draft = result.steps[2];
  for (const locale of ["en", "vi", "zh"] as const) {
    const copy = agentCopy(locale);
    assert.match(copy.result(draft), /F-R4-B001[\s\S]*51%[\s\S]*49%[\s\S]*2025-03-31/);
    assert.match(copy.result(draft).split("\n").at(-1)!, /refinancing|tái tài trợ|再融資/);
    assert.ok(copy.result(result.steps.at(-1)!));
  }
  assert.deepEqual(draft.pages, [{ documentId: "D005", page: 6 }, { documentId: "D003", page: 6 }]);
  assert.equal(workspace.reviews.length, 0);
});

test("an evidence-only cycle succeeds without a graph or a previous cycle's findings", async () => {
  let comparisons = 0;
  const result = await runFeedbackCycle({
    ...fixture(), objective: "Check evidence only.", compare: async () => { comparisons++; return null; },
    decide: async (input) => reply(input.objective.includes("only") && !input.observations?.length ? "evidence_check" : "human_handoff"),
  });
  assert.equal(comparisons, 0);
  assert.equal(result.graph, undefined);
  assert.equal(result.ok, true);
  assert.equal(result.cadenceComplete, false);
  assert.equal(result.steps.at(-1)?.tool, "human_handoff");
  assert.match(cycleAudit("cycle-test", result, false), /mode=manual .*ok=true source=none findings=n\/a cadenceComplete=false/);
  assert.equal(result.calls, 2);
});

test("the sixth slot is reserved for handoff with no sixth planner call", async () => {
  const tools = ["source_inventory", "evidence_check", "temporal_compare", "source_search", "draft_followup"];
  const result = await runFeedbackCycle({ ...fixture(), decide: async (input) => reply(tools[input.observations!.length]) });
  assert.equal(result.calls, 5);
  assert.equal(result.stop, "limit");
  assert.deepEqual(result.steps.map((s) => s.tool), [...tools, "human_handoff"]);
  assert.equal(result.steps.at(-1)?.model, undefined);
  assert.equal(result.steps.at(-1)?.reasonCode, undefined);
});

test("the guide objective can finish on a pinned replay with a code-less planner and one visible graph step", async (context) => {
  const { row, summary } = fixture();
  const actions = ["evidence_check", "temporal_compare", "draft_followup", "human_handoff"];
  const urls: string[] = [];
  let calls = 0;
  context.mock.method(globalThis, "fetch", async (url: string) => {
    urls.push(url);
    if (url === "/pilot/analysis_result_dev.json") return Response.json(row.result);
    return Response.json(reply(actions[calls++]));
  });
  const result = await runFeedbackCycle({ ...fixture(),
    objective: "Check the evidence, compare allocations over time and draft a question for the issuer if a finding needs review.",
    compare: async (analyze) => {
      const input = { ...createAnalysisRequest(workspace, replayDate), requestId: row.requestId };
      await analyze(fileProvider("/pilot/analysis_result_dev.json"), input, new AbortController().signal);
      return summary;
    },
  });
  assert.equal(result.cadenceComplete, true);
  assert.equal(result.calls, 4);
  assert.deepEqual(urls, ["/api/agent-plan", "/api/agent-plan", "/pilot/analysis_result_dev.json", "/api/agent-plan", "/api/agent-plan"]);
  assert.deepEqual(result.steps.map((s) => s.tool), actions);
  assert.ok(result.steps.every((s) => s.reasonSource === "inferred" && !s.httpAttempts));
});

test("the browser requests one decision after each completed action and stops on a rate limit", async (context) => {
  const requests: AgentRequest[] = [];
  context.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/agent-plan");
    assert.equal(init.method, "POST");
    assert.ok(init.signal instanceof AbortSignal);
    const input = agentRequest.parse(JSON.parse(String(init.body)));
    requests.push(input);
    if (requests.length === 2) return Response.json({ error: "quota" }, { status: 429 });
    const plan = parsePlannerOutput(input, '{"tool":"evidence_check"}');
    return Response.json({ model: "test", ...plan });
  });
  const result = await runFeedbackCycle(fixture());
  assert.equal(result.stop, "quota");
  assert.equal(result.cadenceComplete, false);
  assert.deepEqual(result.steps.map((s) => s.tool), ["evidence_check", "human_handoff"]);
  assert.deepEqual(requests, [
    { ...request, observations: [] },
    { ...request, observations: [inspectEvidence(workspace).observation] },
  ]);
});

test("a 503 retries only the HTTP graph request, with the same deadline and a single aggregate observation", async (context) => {
  const { row, summary } = fixture();
  const input = { ...createAnalysisRequest(workspace, replayDate), requestId: row.requestId };
  const signal = new AbortController().signal;
  const sent: RequestInit[] = [];
  context.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    sent.push(init);
    return sent.length === 1 ? new Response(null, { status: 503 }) : Response.json(row.result);
  });
  const states: AgentProgress[] = [];
  const plans: AgentRequest[] = [];
  let comparisons = 0;
  let reads = 0;
  const actions = [
    { tool: "evidence_check", reasonCode: "verify_citations" },
    { tool: "temporal_compare" },
    { tool: "source_search", reasonCode: "trace_flagged_finding" },
    { tool: "draft_followup" },
    { tool: "human_handoff", stop: "review", reasonCode: "review_draft" },
  ];
  const result = await runFeedbackCycle({ ...fixture(),
    compare: async (analyze) => {
      comparisons++;
      await analyze(httpProvider("https://graph.invalid"), input, signal);
      return { ...summary, source: "http" };
    },
    readAnalyses: async () => { reads++; return [{ ...row, source: "http" }]; },
    decide: async (plan) => {
      const action = actions[plans.length];
      plans.push(plan);
      return { model: "test", ...parsePlannerOutput(plan, JSON.stringify(action)) };
    },
    progress: (snapshot) => states.push(snapshot),
  });
  assert.equal(result.cadenceComplete, true);
  assert.equal(result.calls, 5);
  assert.equal(comparisons, 1);
  assert.equal(reads, 1);
  assert.equal(sent.length, 2);
  assert.ok(sent.every((init) => init.signal === signal && init.body === JSON.stringify(input)));
  assert.deepEqual(result.steps.map((s) => s.tool), actions.map((a) => a.tool));
  assert.deepEqual(plans.map((p) => p.observations?.length), [0, 1, 2, 3, 4]);
  assert.doesNotMatch(JSON.stringify(plans), /reasonCode|reasonSource|retryCause|httpAttempts|D003|C011|run-dev/);
  const graph = result.steps[1];
  assert.equal(graph.reasonSource, "inferred");
  assert.equal(graph.reasonCode, "compare_after_evidence");
  assert.equal(graph.httpAttempts, 2);
  assert.equal(graph.retryCause, "unavailable");
  assert.deepEqual(states.flatMap(({ steps }) => steps.filter((s) => s.state === "active" && s.httpAttempts).map((s) => s.httpAttempts)), [1, 2]);
  assert.equal(result.steps.at(-1)?.reasonSource, "model");
  for (const locale of ["en", "vi", "zh"] as const) {
    assert.match(agentReasonText(locale, graph), /inferred|suy ra|推斷/);
    assert.match(agentReasonText(locale, result.steps.at(-1)!), /Model-selected|mô hình chọn|模型選擇/);
    assert.match(agentAttemptText(locale, graph), /2\/2.*(Retry|Thử lại|重試)/);
  }
  const audit = cycleAudit(`cycle-${crypto.randomUUID()}`, result, false);
  assert.match(audit, /httpAttempts=2 retry=unavailable/);
  assert.ok(audit.length <= 240);
});

test("transient graph errors stop after two attempts; denial, quota, invalid data and cancellation stop immediately", async (context) => {
  const input = createAnalysisRequest(workspace, replayDate);
  let respond: () => Response;
  let requests = 0;
  context.mock.method(globalThis, "fetch", async () => { requests++; return respond(); });
  for (const failure of [408, 502, 503, 504, "network", 400, 401, 403, 422, 429, "invalid", "abort", "deadline", "file", "denied"] as const) {
    requests = 0;
    const controller = new AbortController();
    respond = () => {
      if (failure === "network") throw new TypeError("Failed to fetch");
      if (failure === "abort") throw new DOMException("cancelled", "AbortError");
      if (failure === "deadline") controller.abort();
      if (failure === "invalid") return Response.json({ findings: [] });
      return new Response(null, { status: typeof failure === "number" ? failure : 503 });
    };
    const result = await runFeedbackCycle({ ...fixture(),
      decide: async () => reply("temporal_compare"),
      compare: async (analyze) => {
        if (failure === "denied") return null;
        await analyze(failure === "file" ? fileProvider("/sample") : httpProvider("https://graph.invalid"), input, controller.signal);
        return null;
      },
    });
    const retry = failure === "network" ? "network" : failure === 408 || failure === 504 ? "timeout"
      : failure === 502 || failure === 503 ? "unavailable" : undefined;
    assert.equal(requests, failure === "denied" ? 0 : retry ? 2 : 1, String(failure));
    assert.equal(result.steps[0].httpAttempts, failure === "denied" || failure === "file" ? undefined : requests);
    assert.equal(result.steps[0].retryCause, retry);
    assert.equal(result.steps[0].state, "error");
    assert.equal(result.calls, 1);
    assert.equal(result.stop, "graph");
    assert.equal(result.cadenceComplete, false);
    assert.equal(result.steps.length, 2);
  }
});

test("a completed HTTP call is never repeated after a later failure", async (context) => {
  const { row } = fixture();
  let requests = 0;
  context.mock.method(globalThis, "fetch", async () => { requests++; return Response.json(row.result); });
  const result = await runFeedbackCycle({ ...fixture(),
    decide: async () => reply("temporal_compare"),
    compare: async (analyze) => {
      await analyze(httpProvider("https://graph.invalid"), createAnalysisRequest(workspace, replayDate), new AbortController().signal);
      throw new TypeError("Failed to fetch");
    },
  });
  assert.equal(requests, 1);
  assert.equal(result.steps[0].httpAttempts, 1);
  assert.equal(result.steps[0].retryCause, undefined);
  assert.equal(result.stop, "graph");
  assert.equal(result.cadenceComplete, false);
});

test("no eligible claims, graph failure, unavailable drafts and invalid plans cannot advance the schedule", async () => {
  const empty = await runFeedbackCycle({ ...fixture(), replayDate: "2000-01-01", decide: async () => assert.fail() });
  assert.equal(empty.calls, 0);
  assert.equal(empty.stop, "noClaims");
  const graph = await runFeedbackCycle({ ...fixture(), compare: async () => null, decide: async () => reply("temporal_compare") });
  assert.equal(graph.stop, "graph");
  const missing = await runFeedbackCycle({ ...fixture(), readAnalyses: async () => [], decide: async (input) => reply(input.observations?.length ? "draft_followup" : "temporal_compare") });
  assert.equal(missing.steps[0].missingSnapshot, true);
  assert.equal(missing.stop, "invalid");
  const bad = await runFeedbackCycle({ ...fixture(), decide: async () => ({ steps: [] }) });
  const repeated = await runFeedbackCycle({ ...fixture(), decide: async () => reply("source_inventory") });
  const timeout = await runFeedbackCycle({ ...fixture(), decide: async () => { throw new DOMException("timeout", "TimeoutError"); } });
  assert.equal(timeout.stop, "timeout");
  for (const result of [empty, graph, missing, bad, repeated, timeout]) {
    assert.equal(result.ok, false);
    assert.equal(result.cadenceComplete, false);
    assert.ok(result.calls <= 2);
    assert.equal(result.steps.at(-1)?.tool, "human_handoff");
    assert.equal(result.steps.at(-1)?.state, "error");
  }
});
