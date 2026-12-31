import {
  SCHEMA_VERSION,
  workspaceSchema,
  type AnalysisRequest,
  type Claim,
  type ClaimReview,
  type Workspace,
} from "./contracts.ts";
import type { ReconciliationIssue } from "./reconcile.ts";
import { stableReportJson } from "./report.ts";
import { findingState } from "./analysis.ts";

export function emptyWorkspace(): Workspace {
  return {
    schemaVersion: SCHEMA_VERSION,
    issuers: [],
    bonds: [],
    documents: [],
    documentBondLinks: [],
    claims: [],
    evidence: [],
    reviews: [],
  };
}

export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function normalizeQuote(text: string): string {
  return text.normalize("NFKC").replace(/\s+/g, " ").trim();
}

/** Validate all references at the boundary, including restored and imported packs. */
export function validateWorkspace(input: unknown): Workspace {
  const value = workspaceSchema.parse(input);
  for (const collection of [
    value.issuers,
    value.bonds,
    value.documents,
    value.documentBondLinks,
    value.claims,
    value.evidence,
    value.reviews,
  ]) {
    if (new Set(collection.map((row) => row.id)).size !== collection.length)
      throw new Error("Duplicate record IDs in evidence pack.");
  }
  const issuers = new Set(value.issuers.map((row) => row.id));
  const bonds = new Map(value.bonds.map((row) => [row.id, row]));
  const documents = new Map(value.documents.map((row) => [row.id, row]));
  const evidence = new Map(value.evidence.map((row) => [row.id, row]));
  const claims = new Set(value.claims.map((row) => row.id));
  for (const bond of value.bonds)
    if (!issuers.has(bond.issuerId)) throw new Error("Unknown issuer on bond.");
  for (const doc of value.documents) {
    if (!issuers.has(doc.issuerId)) throw new Error("Unknown issuer on document.");
    if ((doc.publicationPrecision === "UNKNOWN") !== (doc.publicationDate === null))
      throw new Error("Publication date and precision disagree.");
    if (doc.pages.some((page, index) => page.number !== index + 1))
      throw new Error("PDF pages must be numbered consecutively from 1.");
  }
  for (const item of value.evidence) {
    const page = documents.get(item.documentId)?.pages.find((row) => row.number === item.page);
    if (!page || !normalizeQuote(page.text).includes(normalizeQuote(item.quote)))
      throw new Error("Evidence quote must match its source page.");
  }
  for (const claim of value.claims) {
    const doc = documents.get(claim.documentId);
    if (!doc || doc.issuerId !== claim.issuerId)
      throw new Error("Claim issuer must match the source document.");
    if (claim.scope === "BOND" && !claim.bondId) throw new Error("Bond scope requires a bond ID.");
    if (claim.bondId && bonds.get(claim.bondId)?.issuerId !== claim.issuerId)
      throw new Error("Unknown or mismatched bond on claim.");
    if (claim.evidenceIds.some((ref) => evidence.get(ref)?.documentId !== claim.documentId))
      throw new Error("Unknown or mismatched evidence on claim.");
  }
  for (const link of value.documentBondLinks) {
    const doc = documents.get(link.documentId);
    if (!doc || !bonds.has(link.bondId) || bonds.get(link.bondId)?.issuerId !== doc.issuerId)
      throw new Error("Invalid document–bond link.");
    const page = doc.pages.find((row) => row.number === link.page);
    if (!page || !normalizeQuote(page.text).includes(normalizeQuote(link.quote)))
      throw new Error("Document–bond link needs a matching source quote.");
  }
  for (const review of value.reviews)
    if (!claims.has(review.claimId)) throw new Error("Unknown claim on review.");
  return value;
}

export function latestReview(workspace: Workspace, claim: Claim): ClaimReview | undefined {
  const rows = workspace.reviews.filter((row) => row.claimId === claim.id && !row.findingId);
  rows.sort((left, right) => {
    if (left.reviewedAt !== right.reviewedAt) return left.reviewedAt < right.reviewedAt ? -1 : 1;
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  });
  return rows.at(-1);
}

/** A date-only publication is available after that entire calendar day in replay. */
export function createAnalysisRequest(
  workspace: Workspace,
  asOfDate: string | null = null,
): AnalysisRequest {
  const checked = validateWorkspace(workspace);
  if (asOfDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(asOfDate))
    throw new Error("Use YYYY-MM-DD for the replay date.");
  const documents =
    asOfDate === null
      ? checked.documents
      : checked.documents.filter(
          (doc) => doc.publicationDate !== null && doc.publicationDate <= asOfDate,
        );
  const documentIds = new Set(documents.map((doc) => doc.id));
  const claims = checked.claims.filter((claim) => documentIds.has(claim.documentId));
  const evidence = checked.evidence.filter((row) => documentIds.has(row.documentId));
  // Minimise what leaves the browser: only the pages cited by the evidence of
  // the included claims are sent for quote verification (G7). Pages that hold
  // no cited evidence stay local; document metadata is kept so rule context
  // (publication date, issuer) still works.
  const citedPages = new Map<string, Set<number>>();
  for (const row of evidence) {
    const set = citedPages.get(row.documentId) ?? new Set<number>();
    set.add(row.page);
    citedPages.set(row.documentId, set);
  }
  const minimisedDocuments = documents.map((doc) => ({
    ...doc,
    pages: doc.pages.filter((page) => citedPages.get(doc.id)?.has(page.number) ?? false),
  }));
  return {
    contractVersion: "sentinel-analysis-v1",
    requestId: newId("run"),
    createdAt: new Date().toISOString(),
    mode: asOfDate === null ? "DOCUMENT_REVIEW" : "HISTORICAL_REPLAY",
    asOfDate,
    workspace: {
      ...checked,
      documents: minimisedDocuments,
      claims,
      evidence,
      documentBondLinks: checked.documentBondLinks.filter((row) => documentIds.has(row.documentId)),
      // Human review decisions are deliberately excluded from analysis inputs.
      reviews: [],
    },
  };
}

export function analysisInputHash(request: AnalysisRequest): string {
  return stableReportJson(request.workspace);
}

export type RenderReportAnalysis = {
  result: import("./contracts.ts").AnalysisResult;
  source: string;
};

export function renderReport(
  workspace: Workspace,
  reconciliation?: Map<string, ReconciliationIssue[]>,
  analysis?: RenderReportAnalysis | null,
): string {
  const lines = [
    "# VeriGreen — disclosure review",
    "",
    `Exported: ${new Date().toISOString()}`,
    "",
    "Document review; publication dates may be unknown.",
    ...(analysis
      ? []
      : ["No automated graph analysis has been run."]),
    "Extraction uncertainty describes source ambiguity only; it is not a verification confidence.",
    "",
  ];
  for (const claim of workspace.claims) {
    const doc = workspace.documents.find((row) => row.id === claim.documentId)!;
    const review = latestReview(workspace, claim);
    const issues = reconciliation?.get(claim.id) ?? [];
    lines.push(
      `## ${claim.text}`,
      "",
      `- Claim: ${claim.id}`,
      `- Scope: ${claim.scope} — ${claim.scopeDescription}`,
      `- Basis: ${claim.basis}`,
      `- Reporting period: ${claim.reportingPeriod || "UNKNOWN"}`,
      `- Publication date: ${doc.publicationDate || "UNKNOWN"}`,
      `- Human review: ${review?.decision || "PENDING"}`,
      ...(review ? [`- Reason: ${review.reason}`] : []),
      `- Extraction uncertainty: ${claim.extractionUncertainty ? `${claim.extractionUncertainty.kind} — ${claim.extractionUncertainty.reason}` : "none flagged"}`,
      ...(claim.extractionMethod === "LLM"
        ? [
            `- Extraction provenance: ${claim.extractionModel ?? "unknown model"} · ${claim.extractionPromptVersion ?? "unknown prompt"} · ${claim.extractionAt ?? "unknown time"}`,
            ...(claim.extractionRunId ? [`- Extraction run: ${claim.extractionRunId}`] : []),
          ]
        : ["- Extraction provenance: manual capture"]),
      ...(issues.length
        ? [
            "- Reconciliation issues (for human review, claim unchanged):",
            ...issues.map((issue) => `  - ${issue.code}: ${issue.message}`),
          ]
        : []),
      "",
    );
    for (const ref of claim.evidenceIds) {
      const item = workspace.evidence.find((row) => row.id === ref)!;
      lines.push(
        `Source: ${doc.title}, PDF page ${item.page}`,
        `URL: ${doc.sourceUrl || "Local upload"}`,
        `SHA-256: ${doc.sha256}`,
        "",
        ...item.quote.split("\n").map((line) => `> ${line}`),
        "",
      );
    }
  }
  if (analysis) {
    const rows = analysis.result.findings;
    lines.push(
      "## Automated findings and human decisions",
      "",
      `- Source: ${analysis.source === "http" ? "live graph service" : "approved replay file"}`,
      `- Engine: ${analysis.result.engine?.name ?? "unknown"} ${analysis.result.engine?.version ?? ""}`.trim(),
      `- Request: ${analysis.result.requestId}`,
      "",
    );
    for (const finding of rows) {
      const { review, status, alertDecision: effectiveAlert, } = findingState(workspace, finding);
      const effectiveStatus = status;
      lines.push(
        `- ${finding.id}${review ? "" : " (pending human review)"}: machine ${finding.status}/${finding.alertDecision} → effective ${effectiveStatus}/${effectiveAlert}`,
        `  - Claims: ${finding.claimIds.join(", ") || "—"}`,
        `  - Reason: ${finding.reason}`,
        `  - Next action: ${finding.nextAction}`,
        `  - Human decision: ${review ? `${review.decision} — ${review.reason}` : "PENDING"}`,
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}
