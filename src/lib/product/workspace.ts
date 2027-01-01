import {
  SCHEMA_VERSION,
  workspaceSchema,
  type AnalysisRequest,
  type Workspace,
} from "./contracts.ts";
import { checkQuote, evidenceStatus, evidenceText } from "./evidence-status.ts";
export { latestReview, normalizeQuote } from "./evidence-status.ts";
import type { ReconciliationIssue } from "./reconcile.ts";
import { stableReportJson } from "./report.ts";
import { findingState } from "./analysis.ts";
import { translateFinding } from "../../components/product/messages.ts";
import { reportText, type ReportLocale } from "./report-locales.ts";
import { relatedComparison, comparisonReference } from "./related-comparison.ts";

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
    if (checkQuote(page?.text, item.quote) !== "MATCHED")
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
    if (checkQuote(page?.text, link.quote) !== "MATCHED")
      throw new Error("Document–bond link needs a matching source quote.");
  }
  for (const review of value.reviews)
    if (!claims.has(review.claimId)) throw new Error("Unknown claim on review.");
  return value;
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
  locale: ReportLocale = "en",
): string {
  const t = reportText[locale];
  const labels = evidenceText[locale];
  const l = (en: string, vi: string, zh: string) => locale === "en" ? en : locale === "vi" ? vi : zh;
  const provenance = l("Extraction provenance", "Nguồn trích xuất", "擷取來源");
  const lines = [
    `# VeriGreen — ${t.title}`,
    "",
    `${l("Exported", "Xuất lúc", "匯出時間")}: ${new Date().toISOString()}`,
    "",
    "Document review; publication dates may be unknown.",
    ...(analysis
      ? []
      : ["No automated graph analysis has been run."]),
    l("Extraction uncertainty describes source ambiguity only; it is not a verification confidence.", "Độ bất định khi trích xuất chỉ phản ánh điểm chưa rõ trong nguồn, không thể hiện mức xác minh.", "擷取的不確定性只反映來源的歧義，並不代表核實程度。"),
    labels.textOnly,
    "",
  ];
  for (const claim of workspace.claims) {
    const { document: doc, review, reviewLabel, citations, summary } = evidenceStatus(
      workspace, claim, locale, analysis?.result.findings,
    );
    if (!doc) throw new Error("Unknown source document on claim.");
    const extraction = [claim.extractionModel, claim.extractionPromptVersion, claim.extractionAt].filter(Boolean).join(" · ");
    const issues = reconciliation?.get(claim.id) ?? [];
    lines.push(
      `## ${claim.text}`,
      "",
      `- ${l("Claim", "Thông tin", "陳述")}: ${claim.id}`,
      ...(claim.valueRaw ? [`- ${t.value}: ${claim.valueRaw} ${claim.unit}`.trimEnd()] : []),
      `- ${l("Scope", "Phạm vi", "範圍")}: ${claim.scope} — ${claim.scopeDescription}`,
      `- ${t.basis}: ${claim.basis}`,
      `- ${l("Reporting period", "Kỳ báo cáo", "報告期")}: ${claim.reportingPeriod || "UNKNOWN"}`,
      `- ${l("Publication date", "Ngày công bố", "公布日期")}: ${doc.publicationDate || "UNKNOWN"}`,
      `- ${t.human}: ${review ? `${review.decision} — ${reviewLabel} · ${review.reviewedAt}` : t.pending}`,
      ...(review ? [`- ${t.reason}: ${review.reason}`] : []),
      `- ${l("Extraction uncertainty", "Độ bất định khi trích xuất", "擷取不確定性")}: ${claim.extractionUncertainty ? `${claim.extractionUncertainty.kind} — ${claim.extractionUncertainty.reason}` : l("none flagged", "chưa ghi nhận", "無標記")}`,
      ...(claim.extractionMethod === "LLM"
        ? [
            ...(extraction ? [`- ${provenance}: ${extraction}`] : []),
            ...(claim.extractionRunId ? [`- ${l("Extraction run", "Lượt trích xuất", "擷取批次")}: ${claim.extractionRunId}`] : []),
            ...(claim.extractionBatchId ? [`- ${l("Extraction batch", "Lô trích xuất", "擷取分批")}: ${claim.extractionBatchId}`] : []),
          ]
        : []),
      ...(citations.length > 1 ? [`- ${labels.local}: ${summary}`] : []),
      ...(issues.length
        ? [
            l("- Reconciliation issues (for human review, claim unchanged):", "- Điểm cần kiểm tra (giữ nguyên nội dung):", "- 待核對事項（保留原陳述）："),
            ...issues.map((issue) => `  - ${issue.code}: ${issue.message}`),
          ]
        : []),
      "",
    );
    for (const citation of citations) {
      const { item } = citation;
      if (!item) throw new Error("Unknown or mismatched evidence on claim.");
      lines.push(
        `${t.source}: ${doc.title}, ${l("PDF page", "trang PDF", "PDF 頁碼")} ${item.page}`,
        `URL: ${doc.sourceUrl || l("Local upload", "Tệp trên thiết bị", "本機檔案")}`,
        `SHA-256: ${doc.sha256}`,
        `- ${labels.citation} ${citation.number}: ${item.id}`,
        `- ${labels.origin}: ${citation.origin}`,
        ...(citation.ocrDetails ? [`- ${citation.ocrDetails}`] : []),
        `- ${labels.local}: ${citation.check}`,
        ...(citation.g7Mismatch ? [`- ${labels.g7}`] : []),
        `- ${labels.freshness}: ${labels[citation.freshness]}`,
        "",
        ...item.quote.split("\n").map((line) => `> ${line}`),
        "",
      );
    }
  }
  if (analysis) {
    const rows = analysis.result.findings;
    lines.push(
      l("## Automated findings and human decisions", "## Phát hiện tự động và quyết định của người duyệt", "## 自動發現及人工決定"),
      "",
      `- ${t.source}: ${analysis.source === "http" ? t.live : t.replay}`,
      ...(analysis.result.engine ? [`- ${l("Engine", "Bộ quy tắc", "引擎")}: ${analysis.result.engine.name} ${analysis.result.engine.version}`] : []),
      `- ${l("Request", "Yêu cầu", "請求")}: ${analysis.result.requestId}`,
      "",
    );
    for (const finding of rows) {
      const { review, status, alertDecision: effectiveAlert, } = findingState(workspace, finding);
      const effectiveStatus = status;
      const related = relatedComparison(finding, rows);
      lines.push(
        `- ${finding.id}${review ? "" : l(" (pending human review)", " (chờ rà soát)", "（待覆核）")}: ${t.machine}: ${finding.status}/${finding.alertDecision}` + (review ? ` → ${t.effective}: ${effectiveStatus}/${effectiveAlert}` : ""),
        `  - ${t.claims}: ${finding.claimIds.join(", ") || "—"}`,
        `  - ${t.reason}: ${related ? comparisonReference(related.id, locale) : translateFinding(locale, finding.reason)}`,
        `  - ${t.action}: ${translateFinding(locale, finding.nextAction)}`,
        `  - ${l("Human decision", "Quyết định của người duyệt", "人工決定")}: ${review ? `${review.decision} — ${review.reason}` : t.pending}`,
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}
