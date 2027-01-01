import {
  agentRequest, availableTools, choiceReason, feedbackResponse, MAX_AGENT_STEPS, MAX_PLANNING_MS,
  type AgentObservation, type AgentReason, type AgentRequest, type AgentTool, type PlannerStop,
} from "./agent-plan.ts";
import {
  agentWorkspace, currentFindings, draftBasis, inspectEvidence, inspectSources, searchSources,
  type AgentPage, type DraftBasis, type GraphSummary,
} from "./agent-tools.ts";
import type { AnalysisProvider, AnalysisRequest, AnalysisResult, Workspace } from "./contracts.ts";
import type { AnalysisRecord } from "./storage.ts";
import { serviceFetch } from "./service-status.ts";

export type AgentStop = PlannerStop | "limit" | "exhausted" | "noClaims" | "invalid" | "timeout" | "quota" | "offline" | "graph" | "tool" | "noChecks";
export type AgentStep = Partial<AgentReason> & {
  tool: AgentTool | "planning";
  state: "done" | "active" | "waiting" | "error";
  httpAttempts?: 1 | 2;
  retryCause?: "network" | "timeout" | "unavailable";
  model?: string;
  observation?: AgentObservation;
  details?: string[];
  pages?: AgentPage[];
  draft?: DraftBasis;
  graph?: GraphSummary;
  missingSnapshot?: boolean;
  stop?: AgentStop;
};

export type AgentProgress = {
  objective: string;
  replayDate: string | null;
  inventory: AgentRequest["inventory"];
  calls: number;
  steps: AgentStep[];
};

export type AgentAnalyze = (provider: AnalysisProvider, request: AnalysisRequest, signal: AbortSignal) => Promise<AnalysisResult>;

function transientGraphFailure(error: unknown): AgentStep["retryCause"] {
  if (!(error instanceof Error)) return;
  // httpProvider reports non-2xx responses with this exact message. Unknown
  // errors (including validation, cancellation, denial and quota) fail closed.
  if (error.name === "TimeoutError" || /^The graph service returned HTTP (408|504)\.$/.test(error.message)) return "timeout";
  if (/^The graph service returned HTTP (502|503)\.$/.test(error.message)) return "unavailable";
  if (error instanceof TypeError && /^(Failed to fetch|fetch failed|Load failed|NetworkError when attempting to fetch resource\.)$/i.test(error.message)) return "network";
}

// Retry within the consented HTTP call, using the same request ID and deadline.
// Leave file fallback, result validation, persistence and planning to their callers.
function graphAnalyzer(step: AgentStep, onAttempt: () => void): AgentAnalyze {
  return async (provider, input, signal) => {
    signal.throwIfAborted();
    if (provider.name !== "http") return provider.analyze(input, signal);
    if (step.httpAttempts) throw new Error("Repeated graph provider");
    step.httpAttempts = 1;
    onAttempt();
    try {
      return await provider.analyze(input, signal);
    } catch (error) {
      const cause = transientGraphFailure(error);
      if (!cause || signal.aborted) throw error;
      step.retryCause = cause;
      step.httpAttempts = 2;
      onAttempt();
      return provider.analyze(input, signal);
    }
  };
}

async function requestDecision(input: AgentRequest, timeoutMs: number) {
  const response = await serviceFetch("/api/agent-plan", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(input), signal: AbortSignal.timeout(timeoutMs),
  });
  if (response.status === 429) throw new Error("quota");
  if (response.status === 504) throw new Error("timeout");
  if (response.status === 422) throw new Error("invalid");
  if (!response.ok) throw new Error("offline");
  return response.json();
}

export async function runFeedbackCycle(options: {
  workspace: Workspace;
  objective: string;
  replayDate: string | null;
  compare: (analyze: AgentAnalyze) => Promise<GraphSummary | null>;
  readAnalyses: () => Promise<AnalysisRecord[]>;
  decide?: (request: AgentRequest, timeoutMs: number) => Promise<unknown>;
  progress?: (current: AgentProgress) => void;
}) {
  const { replayDate, progress, decide = requestDecision } = options;
  const objective = options.objective.trim();
  const workspace = agentWorkspace(options.workspace, replayDate);
  const inventory = { documents: workspace.documents.length, claims: workspace.claims.length, evidence: workspace.evidence.length };
  const observations: AgentObservation[] = [];
  const steps: AgentStep[] = [];
  let graph: GraphSummary | undefined;
  let draft: DraftBasis | undefined;
  let calls = 0;
  let timeLeft = MAX_PLANNING_MS;
  const snapshot = (...pending: AgentStep[]): AgentProgress => ({ objective, replayDate, inventory, calls, steps: [...steps, ...pending] });
  const handoff = (stop: AgentStop, ok: boolean, model?: string, reason?: AgentReason) => {
    const needsReview = observations.some((item) =>
      (item.tool === "temporal_compare" && item.needsReview > 0) || (item.tool === "evidence_check" && item.reviewIssues > 0));
    steps.push({ tool: "human_handoff", state: !ok ? "error" : needsReview ? "waiting" : "done", model, stop, ...reason });
    const result = snapshot();
    progress?.(result);
    // A successful page lookup or evidence check can finish the user's task,
    // but only a completed graph comparison satisfies the monitoring schedule.
    const cadenceComplete = ok && observations.some((item) => item.tool === "temporal_compare");
    return { ...result, stop, ok, graph, needsReview, cadenceComplete };
  };

  if (!inventory.claims) {
    steps.push({ tool: "source_inventory", state: "done", observation: inspectSources(workspace) });
    return handoff("noClaims", false);
  }
  while (steps.length < MAX_AGENT_STEPS - 1) {
    // Parse BEFORE transport: a local tool accidentally including text in its
    // aggregate must fail here, not after it has already left the browser.
    const request = agentRequest.safeParse({ objective, inventory, replayDate, observations });
    if (!request.success) return handoff("invalid", false);
    const allowed = availableTools(request.data);
    if (allowed.length === 1) return handoff("exhausted", true);
    if (timeLeft <= 0) return handoff("timeout", false);
    calls++;
    progress?.(snapshot({ tool: "planning", state: "active" }));
    let payload: unknown;
    const started = Date.now();
    try {
      payload = await decide(request.data, Math.min(timeLeft, 15_000));
    } catch (error) {
      if (error instanceof Error) {
        if (error.name === "TimeoutError" || error.name === "AbortError" || error.message === "timeout") return handoff("timeout", false);
        if (error.message === "invalid" || error.message === "quota") return handoff(error.message, false);
      }
      return handoff("offline", false);
    }
    timeLeft -= Math.max(0, Date.now() - started);
    const checked = feedbackResponse.safeParse(payload);
    if (!checked.success) return handoff("invalid", false);
    const { model, steps: [choice] } = checked.data;
    const { tool } = choice;
    if (!allowed.includes(tool)) return handoff("invalid", false);
    const reason = choiceReason(request.data, choice);
    if (!reason) return handoff("invalid", false);
    if (tool === "human_handoff") {
      if (!steps.length && choice.stop !== "unsupported") return handoff("noChecks", false, model, reason);
      return handoff(choice.stop ?? "review", choice.stop !== "unsupported", model, reason);
    }

    const step: AgentStep = { tool, model, state: "done", ...reason };
    const active = () => progress?.(snapshot({ ...step, state: "active" }));
    active();
    try {
      switch (tool) {
        case "source_inventory":
          step.observation = inspectSources(workspace);
          break;
        case "evidence_check":
          Object.assign(step, inspectEvidence(workspace));
          break;
        case "source_search":
          Object.assign(step, searchSources(workspace, objective, draft));
          break;
        case "temporal_compare": {
          const summary = await options.compare(graphAnalyzer(step, active));
          if (!summary || (summary.source !== "http" && summary.source !== "file")) throw new Error("graph");
          step.graph = graph = summary;
          const records = summary.savedId ? await options.readAnalyses().catch(() => []) : [];
          const flagged = currentFindings(workspace, replayDate, summary, records);
          step.missingSnapshot = flagged === null;
          const candidates = flagged?.map((finding) => draftBasis(workspace, finding)).filter((basis) => basis !== null) ?? [];
          draft = candidates[0];
          step.observation = {
            tool, source: summary.source, findings: summary.findings,
            needsReview: flagged?.length ?? summary.needsReview, draftable: candidates.length,
          };
          break;
        }
        case "draft_followup":
          if (!draft) throw new Error("missing citations");
          step.draft = draft;
          step.pages = draft.pages;
          step.observation = { tool, questions: 1 };
          break;
      }
      if (!step.observation) throw new Error("missing observation");
      observations.push(step.observation);
      steps.push(step);
    } catch {
      steps.push({ ...step, state: "error" });
      return handoff(tool === "temporal_compare" ? "graph" : "tool", false);
    }
  }
  return handoff("limit", true);
}

export function cycleAudit(cycleId: string, cycle: Awaited<ReturnType<typeof runFeedbackCycle>>, automatic: boolean) {
  const comparison = cycle.steps.find((step) => step.tool === "temporal_compare");
  return [
    `cycle=${cycleId}`, `mode=${automatic ? "auto" : "manual"}`, `asOf=${cycle.replayDate ?? "all"}`,
    `steps=${cycle.steps.length}`, `calls=${cycle.calls}`, `stop=${cycle.stop}`, `ok=${cycle.ok}`,
    `source=${cycle.graph?.source ?? "none"}`, `findings=${cycle.graph?.findings ?? "n/a"}`,
    `cadenceComplete=${cycle.cadenceComplete}`, `review=${cycle.needsReview}`,
    `httpAttempts=${comparison?.httpAttempts ?? (cycle.graph?.source === "http" ? "unknown" : 0)}`,
    ...(comparison?.retryCause ? [`retry=${comparison.retryCause}`] : []),
  ].join(" ");
}
