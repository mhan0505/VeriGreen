import type { AnalysisFinding, Workspace } from "./contracts.ts";
import { findingState } from "./analysis.ts";

/** Compare machine observations, never human adjudications or transient run IDs. */
export function repeatedSignal(current: AnalysisFinding, earlier: AnalysisFinding[]) {
  const signature = (row: AnalysisFinding) => JSON.stringify([row.id, row.status, row.alertDecision,
    row.reason, row.nextAction, [...row.claimIds].sort(), [...row.evidenceIds].sort()]);
  const expected = signature(current);
  return earlier.some(row => signature(row) === expected);
}

/** Draft only for a single identifiable issuer; no sending or bulk cross-issuer export. */
export function followUpRows(workspace: Workspace, findings: AnalysisFinding[]) {
  return findings.flatMap(finding => {
    if (findingState(workspace, finding).alertDecision === "NO") return [];
    const claims = workspace.claims.filter(c => finding.claimIds.includes(c.id));
    const issuer = workspace.issuers.find(i => i.id === claims[0]?.issuerId);
    if (!issuer || claims.length !== finding.claimIds.length || claims.some(c => c.issuerId !== issuer.id)) return [];
    const references = workspace.evidence.flatMap(e => {
      if (!finding.evidenceIds.includes(e.id) || !claims.some(c => c.documentId === e.documentId && c.evidenceIds.includes(e.id))) return [];
      const doc = workspace.documents.find(d => d.id === e.documentId && d.issuerId === issuer.id);
      return doc ? [`${doc.title} · p.${e.page}`] : [];
    });
    return [{ id: finding.id, issuer, references: [...new Set(references)],
      metrics: [...new Set(claims.map(c => c.metricName).filter(Boolean))].join(", "),
      dates: [...new Set(claims.map(c => c.eventDate).filter(Boolean))].sort().join(" → ") }];
  });
}
