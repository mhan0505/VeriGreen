import type { AnalysisFinding, AnalysisResult, Claim, Workspace } from "./contracts.ts";

const reviewStatuses = new Set(["SUPPORTED", "CONTRADICTED", "UNVERIFIED", "OUTDATED"]);
const alertDecisions = new Set(["YES", "NO", "NEEDS_REVIEW"]);

function nonemptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function validateAnalysisResult(value: unknown, workspace: Workspace): AnalysisResult {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("AnalysisResult phải là một đối tượng JSON.");

  const result = value as Record<string, unknown>;
  if (result.contractVersion !== "sentinel-analysis-v1")
    throw new Error("AnalysisResult có contractVersion không hợp lệ.");
  const requestId = result.requestId;
  if (!nonemptyString(requestId))
    throw new Error("AnalysisResult.requestId phải là chuỗi khác rỗng.");
  if (!Array.isArray(result.findings))
    throw new Error("AnalysisResult.findings phải là một mảng.");

  const claimIds = new Set(workspace.claims.map((claim) => claim.id));
  const evidenceIds = new Set(workspace.evidence.map((evidence) => evidence.id));
  const claimEvidence = new Map<string, Set<string>>(
    workspace.claims.map((claim) => [claim.id, new Set(claim.evidenceIds)]),
  );
  const findingIds = new Set<string>();
  const findings = result.findings.map((raw, index): AnalysisFinding => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new Error(`Finding #${index + 1} phải là một đối tượng.`);

    const finding = raw as Record<string, unknown>;
    const id = nonemptyString(finding.id) ? finding.id : `#${index + 1}`;
    if (!nonemptyString(finding.id)) throw new Error(`Finding ${id} thiếu ID.`);
    if (findingIds.has(id)) throw new Error(`Finding ${id} bị trùng ID.`);
    findingIds.add(id);
    if (!nonemptyString(finding.reason)) throw new Error(`Finding ${id} thiếu reason.`);
    if (!nonemptyString(finding.nextAction)) throw new Error(`Finding ${id} thiếu nextAction.`);
    if (typeof finding.status !== "string" || !reviewStatuses.has(finding.status))
      throw new Error(`Finding ${id} có status không hợp lệ.`);
    if (typeof finding.alertDecision !== "string" || !alertDecisions.has(finding.alertDecision))
      throw new Error(`Finding ${id} có alertDecision không hợp lệ.`);
    if (!Array.isArray(finding.claimIds) || finding.claimIds.some((ref) => !nonemptyString(ref)))
      throw new Error(`Finding ${id} có claimIds không hợp lệ.`);
    if (finding.claimIds.length === 0) throw new Error(`Finding ${id} phải tham chiếu ít nhất một claim.`);
    if (!Array.isArray(finding.evidenceIds) || finding.evidenceIds.some((ref) => !nonemptyString(ref)))
      throw new Error(`Finding ${id} có evidenceIds không hợp lệ.`);

    const findingClaimIds = finding.claimIds as string[];
    const findingEvidenceIds = finding.evidenceIds as string[];
    if (new Set(findingClaimIds).size !== findingClaimIds.length)
      throw new Error(`Finding ${id} có claimIds bị trùng.`);
    if (new Set(findingEvidenceIds).size !== findingEvidenceIds.length)
      throw new Error(`Finding ${id} có evidenceIds bị trùng.`);
    for (const claimId of findingClaimIds) {
      if (!claimIds.has(claimId))
        throw new Error(`Finding ${id} trỏ tới claim không tồn tại: ${claimId}`);
    }
    for (const evidenceId of findingEvidenceIds) {
      if (!evidenceIds.has(evidenceId))
        throw new Error(`Finding ${id} trỏ tới evidence không tồn tại: ${evidenceId}`);
      if (!findingClaimIds.some((claimId) => claimEvidence.get(claimId)?.has(evidenceId)))
        throw new Error(`Finding ${id} cites evidence unrelated to its claims: ${evidenceId}`);
    }

    return {
      id,
      claimIds: findingClaimIds,
      evidenceIds: findingEvidenceIds,
      status: finding.status as AnalysisFinding["status"],
      alertDecision: finding.alertDecision as AnalysisFinding["alertDecision"],
      reason: finding.reason as string,
      nextAction: finding.nextAction as string,
    };
  });

  const engine = engineOf(result.engine);
  return {
    contractVersion: "sentinel-analysis-v1",
    requestId,
    findings,
    ...(engine ? { engine } : {}),
  };
}

function stringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) return undefined;
  return value as string[];
}

/**
 * Provenance is optional and display-only: a provider that omits it still
 * validates, and malformed provenance is dropped rather than rejecting the
 * findings the user needs to review.
 */
function engineOf(value: unknown): AnalysisResult["engine"] | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  if (!nonemptyString(raw.name) || !nonemptyString(raw.version)) return undefined;
  const engine: NonNullable<AnalysisResult["engine"]> = {
    name: raw.name,
    version: raw.version,
  };
  if (nonemptyString(raw.graphSchema)) engine.graphSchema = raw.graphSchema;
  const domainRules = stringList(raw.domainRules);
  if (domainRules) engine.domainRules = domainRules;
  const genericRules = stringList(raw.genericRules);
  if (genericRules) engine.genericRules = genericRules;
  if (typeof raw.genericApplied === "boolean") engine.genericApplied = raw.genericApplied;
  if (typeof raw.graphNodes === "number" && Number.isInteger(raw.graphNodes) && raw.graphNodes >= 0)
    engine.graphNodes = raw.graphNodes;
  if (typeof raw.graphEdges === "number" && Number.isInteger(raw.graphEdges) && raw.graphEdges >= 0)
    engine.graphEdges = raw.graphEdges;
  return engine;
}
export function findingReview(workspace: Workspace, finding: AnalysisFinding) {
  const direct = workspace.reviews.filter((review) => review.findingId === finding.id && (!review.findingReason || review.findingReason === finding.reason) && finding.claimIds.includes(review.claimId)).at(-1);
  if (direct) return direct;
  // Legacy claim reviews apply only when every cited claim has the same latest
  // decision. Supporting one claim cannot dismiss a multi-claim contradiction.
  const reviews = finding.claimIds.map((id) => workspace.reviews.filter((review) => review.claimId === id && !review.findingId).at(-1));
  if (!reviews.length || reviews.some((review) => !review || review.decision !== reviews[0]?.decision)) return undefined;
  return reviews.at(-1);
}

export function findingState(workspace: Workspace, finding: AnalysisFinding) {
  const review = findingReview(workspace, finding);
  const status = review?.decision ?? finding.status;
  const alertDecision = review
    ? status === "CONTRADICTED" ? "YES" : status === "UNVERIFIED" ? "NEEDS_REVIEW" : "NO"
    : finding.alertDecision;
  return { review, status, alertDecision };
}

/**
 * Triage order for the Findings list. The machine signal (original status and
 * alert decision) decides what needs attention first; a human decision never
 * reorders the list. Ties keep the engine's original order.
 */
export function findingTriageRank(finding: AnalysisFinding): number {
  if (finding.status === "CONTRADICTED" || finding.alertDecision === "YES") return 0;
  if (finding.status === "UNVERIFIED" || finding.alertDecision === "NEEDS_REVIEW") return 1;
  return 2;
}

export function sortFindingsForTriage(findings: AnalysisFinding[]): AnalysisFinding[] {
  return findings
    .map((finding, index) => ({ finding, index, rank: findingTriageRank(finding) }))
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map((entry) => entry.finding);
}

export function findingScope(text: string, claims: Claim[], locale: string): string {
  const scopes = [...new Set(claims.map((claim) => claim.scope))];
  if (!scopes.length || scopes.includes("BOND")) return text;
  const labels: Record<string, string[]> = {
    PORTFOLIO: ["Portfolio scope", "Phạm vi danh mục", "投資組合範圍"],
    ISSUER: ["Issuer scope", "Phạm vi tổ chức phát hành", "發行人範圍"],
    PROJECT: ["Project scope", "Phạm vi dự án", "項目範圍"],
    PROGRAMME: ["Programme scope", "Phạm vi chương trình", "計劃範圍"],
    UNKNOWN: ["Unknown scope", "Phạm vi chưa xác định", "範圍未確定"],
  };
  const index = locale === "vi" ? 1 : locale === "zh" ? 2 : 0;
  const scope = scopes.map((value) => labels[value]?.[index] ?? value).join(" / ");
  for (const bondId of new Set(claims.map((claim) => claim.bondId).filter(Boolean))) {
    text = text.replaceAll(`bond ${bondId}`, scope).replaceAll(`債券 ${bondId}`, scope);
  }
  return text;
}

