import type { AnalysisResult, Claim, Workspace } from "./contracts.ts";
import type { ReconciliationIssue } from "./reconcile.ts";
import { findingState } from "./analysis.ts";
import { latestReview, renderReport } from "./workspace.ts";
import { publishedBy, reportAnalysisState, type ReportRequest } from "./report.ts";
import { reportText, type ReportLocale } from "./report-locales.ts";
import { reportBriefMarkdown } from "./report-brief.ts";
import { instrumentLines } from "./report-audit.ts";

type Analysis = { result: AnalysisResult; source: string; cutoff: string | null; stale: boolean };

/** Intersect the bond/search view, publication cutoff and selection before any export. */
export function reportScope(
  workspace: Workspace,
  visible: Claim[],
  cutoff: string | null,
  selection: string[] | null,
  analysis: Analysis | null,
) {
  const documents = new Set(workspace.documents.filter((doc) => publishedBy(doc.publicationDate, cutoff)).map((doc) => doc.id));
  const evidence = new Map(workspace.evidence.map((item) => [item.id, item.documentId]));
  const eligible = visible.filter((claim) => documents.has(claim.documentId) && claim.evidenceIds.length &&
    claim.evidenceIds.every((id) => evidence.get(id) === claim.documentId));
  const ids = selection && new Set(selection);
  const selected = ids ? eligible.filter((claim) => ids.has(claim.id)) : eligible;
  const claims = new Map(selected.map((claim) => [claim.id, claim]));
  const omission = !analysis ? "no-analysis" : analysis.cutoff !== cutoff ? "date-mismatch" : analysis.stale ? "stale" : undefined;
  const findings = !analysis || omission ? [] : analysis.result.findings.filter((row) =>
    row.claimIds.length > 0 && row.claimIds.every((id) => claims.get(id)?.evidenceIds.some(ref=>row.evidenceIds.includes(ref))) &&
    row.evidenceIds.every((id) => row.claimIds.some((ref) => claims.get(ref)?.evidenceIds.includes(id))));
  const graph: Pick<ReportRequest, "analysis" | "analysisOmission"> = !analysis || omission
    ? { analysisOmission: omission }
    : { analysis: {
        asOfDate: cutoff,
        requestId: analysis.result.requestId,
        source: analysis.source,
        engine: analysis.result.engine,
        totalFindings: analysis.result.findings.length,
        findings: findings.map((row) => {
          const state = findingState(workspace, row);
          return {
            findingId: row.id,
            rule: /^F-([RG]\d+)-/.exec(row.id)?.[1] ?? "UNKNOWN",
            claimIds: row.claimIds,
            evidenceIds: row.evidenceIds,
            status: row.status,
            alertDecision: row.alertDecision,
            reason: row.reason,
            nextAction: row.nextAction,
            effectiveStatus: state.status,
            effectiveAlertDecision: state.alertDecision,
            reviewDecision: state.review?.decision ?? null,
            reviewReason: state.review?.reason ?? null,
          };
        }),
      } };
  return { cutoff, eligible, selected, findings, graph, state: reportAnalysisState(graph) } as const;
}

export function scopedReportRequest(
  workspace: Workspace,
  reconciliation: Map<string, ReconciliationIssue[]>,
  scope: ReturnType<typeof reportScope>,
  title: string,
  locale: ReportLocale,
): ReportRequest {
  const documents = new Map(workspace.documents.map((doc) => [doc.id, doc]));
  const evidence = new Map(workspace.evidence.map((item) => [item.id, item]));
  return {
    title: title.trim() || reportText[locale].title,
    locale,
    asOfDate: scope.cutoff,
    ...scope.graph,
    findings: scope.selected.map((claim) => {
      const doc = documents.get(claim.documentId)!;
      const review = latestReview(workspace, claim);
      const bond = workspace.bonds.find(b => b.id === claim.bondId && b.issuerId === claim.issuerId);
      const issuer = workspace.issuers.find(i => i.id === claim.issuerId);
      return {
        ...(bond && issuer ? { instrument: { issuer: issuer.legalName, name: bond.name, isin: bond.isin, confirmed: bond.identityStatus === "CONFIRMED" } } : {}),
        claimId: claim.id,
        text: claim.text,
        eventType: claim.eventType,
        scope: claim.scope,
        scopeDescription: claim.scopeDescription,
        basis: claim.basis,
        reportingPeriod: claim.reportingPeriod,
        metricName: claim.metricName,
        valueRaw: claim.valueRaw,
        unit: claim.unit,
        uncertainty: claim.extractionUncertainty ?? null,
        reviewDecision: review?.decision ?? null,
        reviewReason: review?.reason ?? null,
        reconciliation: (reconciliation.get(claim.id) ?? []).map(({ code, severity, message }) => ({ code, severity, message })),
        evidence: claim.evidenceIds.map((id) => {
          const item = evidence.get(id)!;
          return {
            evidenceId: id,
            documentTitle: doc.title,
            documentType: doc.type,
            publisher: doc.publisher,
            publicationDate: doc.publicationDate,
            page: item.page,
            quote: item.quote,
          };
        }),
      };
    }),
  };
}

/** Historical reasons stay on device; append them only to the final local copy.
 * Never disclose a finding review outside its claim, reason and comparison. */
export function decisionAppendix(workspace:Workspace,scope:ReturnType<typeof reportScope>,locale:ReportLocale) {
  const selected = new Set(scope.selected.map(item=>item.id));
  const rows = workspace.reviews.filter(review=>selected.has(review.claimId) && (!review.findingId ||
    scope.findings.some(row=>row.id===review.findingId && row.claimIds.includes(review.claimId) &&
      (!review.findingReason || row.reason===review.findingReason))));
  if (!rows.length) return '';
  const title = locale==='vi' ? 'Lịch sử quyết định tại thời điểm lập báo cáo' : locale==='zh' ? '編製報告時的決定紀錄' : 'Decision history at report preparation';
  const unknown = locale==='vi' ? 'Không ghi tên người duyệt' : locale==='zh' ? '未記錄覆核人姓名' : 'Reviewer name not recorded';
  return `\n\n## ${title}\n\n${unknown}\n\n` + rows.map(row=>
    `- ${[row.reviewedAt,row.claimId,row.findingId,row.decision].filter(Boolean).join(' · ')}\n${row.reason.split('\n').map(line=>`> ${line}`).join('\n')}`
  ).join('\n\n');
}

/** Keep the local export's original page quotes, provenance and hashes. */
export function exportEvidenceReport(
  workspace: Workspace,
  reconciliation: Map<string, ReconciliationIssue[]>,
  scope: ReturnType<typeof reportScope>,
  locale: ReportLocale,
) {
  const { analysis } = scope.graph;
  const labels = reportText[locale];
  const markdown = renderReport({ ...workspace, claims: scope.selected }, reconciliation, analysis && {
    source: analysis.source,
    result: {
      contractVersion: "sentinel-analysis-v1",
      requestId: analysis.requestId,
      engine: analysis.engine,
      findings: scope.findings,
    },
  }, locale);
  const request = scopedReportRequest(workspace, reconciliation, scope, "", locale);
  // Replace only the legacy boilerplate, never source passages or review notes.
  return markdown.replace(/^Document review; publication dates may be unknown\.(?:\nNo automated graph analysis has been run\.)?/m, () => [
    scope.cutoff ? labels.export(scope.cutoff) : labels.allDates,
    ...instrumentLines(request),
    `${labels.claims}: ${scope.selected.length} · ${labels.findings}: ${analysis ? scope.findings.length : '—'}`,
    "",
    reportBriefMarkdown(request),
    "",
  ].join("\n")) + decisionAppendix(workspace,scope,locale);
}
