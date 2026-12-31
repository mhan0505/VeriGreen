import { z } from "zod";

export const SCHEMA_VERSION = "green-bond-v2" as const;
export const eventTypes = [
  "PROCEEDS_ALLOCATION",
  "REPORTING_EVIDENCE",
  "COMMITMENT_CHANGE_INCONSISTENCY",
] as const;
export const scopeLevels = [
  "BOND",
  "PROGRAMME",
  "PORTFOLIO",
  "ISSUER",
  "PROJECT",
  "UNKNOWN",
] as const;
export const claimBases = [
  "COMMITMENT",
  "REPORTED_ACTUAL",
  "ESTIMATE",
  "REVIEW_OPINION",
  "SEARCH_OBSERVATION",
  "UNKNOWN",
] as const;
export const uncertaintyKinds = [
  "EXTRACTION_AMBIGUOUS",
  "SOURCE_INCOMPLETE",
  "SCOPE_AMBIGUOUS",
] as const;
/**
 * Extraction ambiguity only — never a verification confidence or a review
 * decision. Absent/null means the model did not flag anything, not "verified".
 */
export const uncertaintySchema = z.object({
  kind: z.enum(uncertaintyKinds),
  reason: z.string().min(1).max(600),
});
export const documentTypes = [
  "ISSUANCE_TERMS",
  "LISTING_EVIDENCE",
  "FRAMEWORK",
  "EXTERNAL_REVIEW",
  "ALLOCATION_REPORT",
  "IMPACT_REPORT",
  "COMBINED_REPORT",
  "OTHER",
] as const;

const id = z.string().min(1);
const isoDate = z.iso.date();
const issuerSchema = z.object({ id, legalName: z.string().min(1) });
const bondSchema = z.object({
  id,
  issuerId: id,
  name: z.string().min(1),
  isin: z.string(),
  identityStatus: z.enum(["CONFIRMED", "NEEDS_REVIEW"]),
  identityNote: z.string(),
});
const pageSchema = z.object({
  number: z.number().int().positive(),
  text: z.string(),
  // Present only when the page text came from opt-in OCR. `source` stays
  // "PDF_TEXT" for native text; OCR pages carry engine and confidence so the
  // UI can flag uncertain text and the graph never treats it as verified.
  ocr: z
    .object({
      engine: z.string().max(60),
      confidence: z.number().int().min(0).max(100),
      at: z.iso.datetime(),
      needsReview: z.boolean(),
    })
    .optional(),
});
const documentSchema = z.object({
  id,
  issuerId: id,
  title: z.string().min(1),
  type: z.enum(documentTypes),
  publisher: z.string(),
  sourceUrl: z.union([z.literal(""), z.url({ protocol: /^https?$/ })]),
  filename: z.string(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  publicationDate: isoDate.nullable(),
  publicationPrecision: z.enum(["DAY", "UNKNOWN"]),
  reportingPeriod: z.string(),
  importedAt: z.iso.datetime(),
  pages: z.array(pageSchema).min(1),
  pdfPath: z.string().optional(),
  origin: z.enum(["PINNED_PILOT", "UPLOAD"]),
});
const linkSchema = z.object({
  id,
  documentId: id,
  bondId: id,
  relationship: z.enum(["TERMS_FOR", "FRAMEWORK_APPLIES_TO", "REVIEW_COVERS", "REPORT_COVERS"]),
  status: z.enum(["CONFIRMED", "NEEDS_REVIEW", "REJECTED"]),
  page: z.number().int().positive(),
  quote: z.string().min(1),
});
const evidenceSchema = z.object({
  id,
  documentId: id,
  page: z.number().int().positive(),
  quote: z.string().min(1),
});
const reviewSchema = z.object({
  id,
  claimId: id,
  findingId: id.optional(),
  findingReason: z.string().optional(),
  decision: z.enum(["SUPPORTED", "CONTRADICTED", "UNVERIFIED", "OUTDATED"]),
  reason: z.string().min(1),
  reviewedAt: z.iso.datetime(),
});
const claimSchema = z.object({
  id,
  issuerId: id,
  bondId: id.nullable(),
  documentId: id,
  evidenceIds: z.array(id).min(1),
  text: z.string().min(1),
  eventType: z.enum(eventTypes),
  scope: z.enum(scopeLevels),
  scopeDescription: z.string().min(1),
  basis: z.enum(claimBases),
  eventDate: isoDate.nullable(),
  reportingPeriod: z.string(),
  metricName: z.string(),
  valueRaw: z.string(),
  unit: z.string(),
  createdAt: z.iso.datetime(),
  extractionMethod: z.enum(["MANUAL", "LLM"]),
  // Provenance for model-extracted claims (PR07): which model and prompt
  // produced this claim, when, and what it cost in tokens. Kept optional so
  // previously saved workspaces and manually captured claims still validate.
  extractionModel: z.string().max(80).optional(),
  extractionPromptVersion: z.string().max(40).optional(),
  extractionAt: z.iso.datetime().optional(),
  extractionTokens: z
    .object({
      prompt: z.number().int().nonnegative(),
      completion: z.number().int().nonnegative(),
    })
    .optional(),
  // Extraction ambiguity flagged by the model (PR08). Optional so workspaces
  // saved before this field existed still validate unchanged.
  extractionUncertainty: uncertaintySchema.nullable().optional(),
  // Links a claim back to the extraction run/batch that created it (PR09).
  extractionRunId: z.string().max(120).optional(),
  extractionBatchId: z.string().max(120).optional(),
});

export const workspaceSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  issuers: z.array(issuerSchema),
  bonds: z.array(bondSchema),
  documents: z.array(documentSchema),
  documentBondLinks: z.array(linkSchema),
  claims: z.array(claimSchema),
  evidence: z.array(evidenceSchema),
  reviews: z.array(reviewSchema),
});

export type Issuer = z.infer<typeof issuerSchema>;
export type Bond = z.infer<typeof bondSchema>;
export type ProductDocument = z.infer<typeof documentSchema>;
export type Evidence = z.infer<typeof evidenceSchema>;
export type Claim = z.infer<typeof claimSchema>;
export type ClaimReview = z.infer<typeof reviewSchema>;
export type ExtractionUncertainty = z.infer<typeof uncertaintySchema>;
export type Workspace = z.infer<typeof workspaceSchema>;

/** Graph implementations consume these records; product code never imports a graph engine. */
export interface AnalysisRequest {
  contractVersion: "sentinel-analysis-v1";
  requestId: string;
  createdAt: string;
  mode: "DOCUMENT_REVIEW" | "HISTORICAL_REPLAY";
  asOfDate: string | null;
  workspace: Workspace;
}

export interface AnalysisFinding {
  id: string;
  claimIds: string[];
  evidenceIds: string[];
  status: ClaimReview["decision"];
  alertDecision: "YES" | "NO" | "NEEDS_REVIEW";
  reason: string;
  nextAction: string;
}

/** Optional provenance metadata returned by a live graph engine. */
export interface AnalysisEngine {
  name: string;
  version: string;
  graphSchema?: string;
  domainRules?: string[];
  genericRules?: string[];
  genericApplied?: boolean;
  graphNodes?: number;
  graphEdges?: number;
}

export interface AnalysisResult {
  contractVersion: AnalysisRequest["contractVersion"];
  requestId: string;
  findings: AnalysisFinding[];
  /** Absent when a provider did not report engine provenance. */
  engine?: AnalysisEngine;
}

export interface AnalysisProvider {
  readonly name: string;
  analyze(request: AnalysisRequest, signal?: AbortSignal): Promise<AnalysisResult>;
}
