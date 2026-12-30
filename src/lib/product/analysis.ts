import type { AnalysisFinding, AnalysisResult, Workspace } from "./contracts.ts";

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
