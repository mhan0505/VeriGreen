import type { AnalysisFinding, Claim, ProductDocument, Workspace } from "./contracts.ts";
import { findingState } from "./analysis.ts";
import { latestReview } from "./workspace.ts";

/** A queue item is one claim, even if it has multiple open findings. */
export function reviewScope(workspace: Workspace, claims: Claim[], findings: AnalysisFinding[] = []) {
  const open = new Map<string, AnalysisFinding[]>();
  const reviewed = new Set<string>();
  const unresolved = new Set<string>();
  for (const finding of findings) {
    const state = findingState(workspace, finding);
    for (const id of finding.claimIds) {
      if (state.review && state.alertDecision === "NO") reviewed.add(id);
      else unresolved.add(id);
      if (state.alertDecision !== "NO") {
        const alerts = open.get(id) ?? [];
        alerts.push(finding);
        open.set(id, alerts);
      }
    }
  }
  const unassessed = new Set<string>();
  const insufficient = new Set<string>();
  const pending = claims.filter(claim => {
    const decision = latestReview(workspace, claim)?.decision;
    if (!decision || decision === "OUTDATED") unassessed.add(claim.id);
    if (decision === "UNVERIFIED") insufficient.add(claim.id);
    // Retain the legacy queue effect of OUTDATED and resolved findings.
    if (reviewed.has(claim.id) && !unresolved.has(claim.id)) return false;
    return open.has(claim.id) || !decision || decision === "UNVERIFIED";
  });
  return { pending, unassessed, insufficient, open };
}

export type OverviewScope = {
  workspace: Workspace;
  documents: readonly ProductDocument[];
  claims: readonly Claim[];
  pending: readonly Claim[];
  hasMonitorRecords: boolean;
  findings: number | null;
  stale: boolean;
};

// The desk supplies the unfiltered scope and owns eligibility for the review queue.
export function overviewStep(scope: OverviewScope) {
  const { workspace, documents, claims, pending, hasMonitorRecords, findings, stale } = scope;
  if (!workspace.bonds.length) {
    if (documents.length) return "sources";
    return hasMonitorRecords ? "monitor" : "empty";
  }
  if (!documents.length) return "upload";
  if (!claims.length) return "capture";
  if (pending.length) return "review";
  if (findings === null) return "compare";
  if (stale) return "refresh";
  return findings ? "findings" : "report";
}

export function firstReviewReason(workspace: Workspace, claim: Claim) {
  const review = latestReview(workspace, claim);
  if (!review) return "pending";
  if (review.decision === "UNVERIFIED") return "insufficient";
  // A claim with another decision can only remain in the queue through an open alert.
  return "alert";
}

export function pageCounts(documents: readonly ProductDocument[]) {
  let total = 0;
  let withText = 0;
  let ocrReview = 0;
  let toCheck = 0;
  for (const doc of documents) {
    for (const page of doc.pages) {
      total++;
      const hasText = Boolean(page.text.trim());
      if (hasText) withText++;
      if (page.ocr?.needsReview) ocrReview++;
      if (!hasText || page.ocr?.needsReview) toCheck++;
    }
  }
  return { total, withText, ocrReview, toCheck };
}

export function watchlistRows(workspace: Workspace) {
  const issuers = new Map(workspace.issuers.map((issuer) => [issuer.id, issuer.legalName]));
  const documents = new Map(workspace.documents.map((doc) => [doc.id, doc]));
  const issuerDocs = new Map<string, number>();
  const sharedClaims = new Map<string, number>();
  const assignedClaims = new Map<string, number>();
  const links = new Map<string, Workspace["documentBondLinks"]>();
  for (const doc of workspace.documents) {
    issuerDocs.set(doc.issuerId, (issuerDocs.get(doc.issuerId) ?? 0) + 1);
  }
  for (const claim of workspace.claims) {
    const counts = claim.bondId ? assignedClaims : sharedClaims;
    const id = claim.bondId ?? claim.issuerId;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  for (const link of workspace.documentBondLinks) {
    if (link.status === "REJECTED") continue;
    const rows = links.get(link.bondId) ?? [];
    rows.push(link);
    links.set(link.bondId, rows);
  }
  return workspace.bonds.map((bond) => {
    const citations = (links.get(bond.id) ?? []).map((link) => ({
      ...link,
      title: documents.get(link.documentId)?.title,
    }));
    return {
      bond,
      issuer: issuers.get(bond.issuerId),
      issuerDocs: issuerDocs.get(bond.issuerId) ?? 0,
      // Match the desk scope, including issuer claims with no assigned instrument.
      claims: (assignedClaims.get(bond.id) ?? 0) + (sharedClaims.get(bond.issuerId) ?? 0),
      confirmed: citations.filter((link) => link.status === "CONFIRMED"),
      suggested: citations.filter((link) => link.status === "NEEDS_REVIEW"),
    };
  });
}
