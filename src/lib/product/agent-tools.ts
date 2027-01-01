import { findingState, sortFindingsForTriage, validateAnalysisResult } from "./analysis.ts";
import type { AgentObservation } from "./agent-plan.ts";
import type { AnalysisFinding, Claim, Workspace } from "./contracts.ts";
import { workspaceReconciliation } from "./reconcile.ts";
import type { AnalysisRecord } from "./storage.ts";
import { createAnalysisRequest, normalizeQuote } from "./workspace.ts";
import { financingContext } from "./follow-up.ts";

export type AgentPage = { documentId: string; page: number; snippet?: string };
export type GraphSummary = {
  savedId: string | null;
  requestId: string;
  engineVersion: string | null;
  source: string;
  findings: number;
  needsReview: number;
};

// The graph gets cited pages only. Local search can inspect ALL pages of the
// same eligible documents. Never widen the date cut to fill a reporting gap.
export function agentWorkspace(workspace: Workspace, replayDate: string | null): Workspace {
  const scoped = createAnalysisRequest(workspace, replayDate).workspace;
  const ids = new Set(scoped.documents.map((doc) => doc.id));
  return { ...scoped, documents: workspace.documents.filter((doc) => ids.has(doc.id)), reviews: workspace.reviews };
}

export function inspectSources(workspace: Workspace) {
  const periods = workspace.claims.map((claim) => claim.reportingPeriod.trim());
  return {
    tool: "source_inventory",
    readablePages: workspace.documents.reduce((n, doc) => n + doc.pages.filter((page) => page.text.trim()).length, 0),
    reportingPeriods: new Set(periods.filter(Boolean)).size,
    missingPeriods: periods.filter((period) => !period).length,
  } satisfies AgentObservation;
}

function citations(workspace: Workspace, ids: string[]): AgentPage[] {
  const unique = new Map<string, AgentPage>();
  for (const id of ids) {
    const row = workspace.evidence.find((item) => item.id === id);
    if (row) unique.set(`${row.documentId}:${row.page}`, { documentId: row.documentId, page: row.page });
  }
  return [...unique.values()];
}

export function inspectEvidence(workspace: Workspace) {
  const issues = [...workspaceReconciliation(workspace)].flatMap(([claimId, checks]) =>
    checks.filter((check) => check.severity === "REVIEW").map(({ code }) => ({ claimId, code })),
  );
  const affected = new Set(issues.map((row) => row.claimId));
  const observation = {
    tool: "evidence_check", reviewIssues: issues.length, affectedClaims: affected.size,
    periodIssues: issues.filter((issue) => issue.code.startsWith("PERIOD_")).length,
  } satisfies AgentObservation;
  const sample = issues.slice(0, 3);
  const ids = sample.flatMap(({ claimId }) => workspace.claims.find((row) => row.id === claimId)?.evidenceIds ?? []);
  return { observation, details: sample.map(({ claimId, code }) => `${claimId} · ${code}`), pages: citations(workspace, ids).slice(0, 3) };
}

// A pinned replay may reuse a request ID across runs. Require this exact saved
// analysis as well, then revalidate every claim and evidence link before use.
export function currentFindings(workspace: Workspace, date: string | null, graph: GraphSummary, records: AnalysisRecord[]) {
  const row = records.find((r) => r.resultId === graph.savedId && r.requestId === graph.requestId && r.asOfDate === date && r.source === graph.source);
  if (!row) return null;
  const result = validateAnalysisResult(row.result, workspace);
  if (result.requestId !== graph.requestId || result.findings.length !== graph.findings) return null;
  return sortFindingsForTriage(result.findings).filter((finding) => findingState(workspace, finding).alertDecision !== "NO");
}

export type DraftBasis = {
  financing?: ReturnType<typeof financingContext>;
  findingId: string;
  issuerId: string;
  claims: Pick<Claim, "id" | "metricName" | "valueRaw" | "unit" | "reportingPeriod" | "eventDate" | "scope" | "basis">[];
  pages: AgentPage[];
};

export function draftBasis(workspace: Workspace, finding: AnalysisFinding): DraftBasis | null {
  const linked = finding.claimIds.flatMap((id) => {
    const claim = workspace.claims.find((item) => item.id === id);
    return claim && claim.evidenceIds.some((ref) => finding.evidenceIds.includes(ref)) ? [claim] : [];
  });
  if (!linked.length || new Set(linked.map((claim) => claim.issuerId)).size !== 1) return null;
  // Include the latest cited period even if earlier claims filled the sample.
  const latest = linked.reduce((a, b) => (a.eventDate ?? "") >= (b.eventDate ?? "") ? a : b);
  const sample = [...new Set([...linked.slice(0, 2), latest])];
  const ids = sample.map((claim) => claim.evidenceIds.find((id) => finding.evidenceIds.includes(id))!);
  const pages = citations(workspace, ids);
  if (!pages.length) return null;
  return {
    findingId: finding.id, issuerId: latest.issuerId, pages, financing: financingContext(workspace, finding),
    claims: sample.map(({ id, metricName, valueRaw, unit, reportingPeriod, eventDate, scope, basis }) =>
      ({ id, metricName, valueRaw, unit, reportingPeriod, eventDate, scope, basis })),
  };
}

const topics = [
  ["refinancing", "refinanced", "tái tài trợ", "再融資"],
  ["allocation", "allocated", "phân bổ", "分配"],
  ["emissions", "co2", "phát thải", "排放"],
  ["energy", "năng lượng", "能源"],
  ["impact", "tác động", "影響"],
  ["assurance", "đảm bảo", "鑒證"],
];
const ignore = new Set("find search relevant pages page documents check report reporting source sources evidence monitor changes compare draft review issuer question follow missing period about with this that from only please show where year data bond claims claim latest cited share and the for new".split(" "));

export function searchSources(workspace: Workspace, objective: string, basis?: DraftBasis) {
  // For a potential period gap, seek the earlier metric in the latest period.
  // A matching page is only a lead; never convert a hit into a new claim.
  const claims = basis?.claims ?? [];
  const latest = claims.map((claim) => claim.eventDate ?? "").sort().at(-1);
  const earlier = claims.filter((claim) => claim.eventDate && latest && claim.eventDate < latest);
  const metrics = [...new Set((earlier.length ? earlier : claims).map((claim) => claim.metricName.trim()).filter(Boolean))];
  const text = normalizeQuote(metrics.join(" ") || objective).toLowerCase();
  const keywords = topics.filter((group) => group.some((term) => text.includes(term))).flat();
  const literal = (text.match(/[\p{L}\d]{3,}/gu) ?? []).filter((word) => !ignore.has(word) && !/^\d{4}$/.test(word));
  const year = objective.match(/\b(?:19|20)\d{2}\b/)?.[0] ?? latest?.slice(0, 4);
  const terms = [...new Set(keywords.length ? keywords : literal)].slice(0, 24);
  if (!terms.length && year) terms.push(year);
  const hits: (AgentPage & { score: number })[] = [];
  let pagesSearched = 0;
  for (const doc of workspace.documents) {
    if (basis && doc.issuerId !== basis.issuerId) continue;
    for (const page of doc.pages) {
      if (!page.text.trim()) continue;
      pagesSearched++;
      const normalized = normalizeQuote(page.text);
      const haystack = normalized.toLowerCase();
      const matches = terms.filter((term) => haystack.includes(term));
      if (!matches.length) continue;
      const start = Math.max(0, haystack.indexOf(matches[0]) - 45);
      const crossReference = earlier.length && /(?:earlier|previous|prior)\b.{0,35}\breports?\b|báo cáo (?:trước|kỳ trước)|往年報告/.test(haystack);
      const score = matches.length + (year && haystack.includes(year) ? 3 : 0)
        + (year && doc.reportingPeriod.includes(year) ? 2 : 0)
        + (crossReference ? 1 : 0)
        + (doc.type.endsWith("_REPORT") ? 1 : 0);
      hits.push({ documentId: doc.id, page: page.number, snippet: normalized.slice(start, start + 150), score });
    }
  }
  const observation = { tool: "source_search", pagesSearched, candidatePages: hits.length } satisfies AgentObservation;
  return { observation, pages: hits.sort((a, b) => b.score - a.score).slice(0, 3), details: [basis?.findingId, ...metrics, year].filter((s): s is string => !!s) };
}
