/** Shared contracts. Swap extractors later; keep these shapes stable. */

export type SourceKind = "HKEX_FILING" | "COMPANY_IR" | "NEWS";

export type EventType =
  | "FINANCIAL_DETERIORATION"
  | "LEGAL_REGULATORY"
  | "MANAGEMENT_GOVERNANCE";

export type VerifyStatus = "SUPPORTED" | "CONTRADICTED" | "UNVERIFIED" | "OUTDATED";

export type Severity = "HIGH" | "MEDIUM" | "LOW";

export interface Company {
  id: string;
  name: string;
  ticker: string;
  sector: string;
}

export interface SourceDoc {
  id: string;
  companyId: string;
  title: string;
  source: SourceKind;
  publisher: string;
  publishedAt: string;
  body: string;
  /** Same underlying release as this document id — not an independent source. */
  reprintsOf?: string;
}

export interface ClaimMetric {
  name: string;
  value: number;
  unit: string;
  period: string;
}

export interface ExtractedEvent {
  id: string;
  companyId: string;
  docId: string;
  type: EventType;
  summary: string;
  eventTime: string;
  publicationTime: string;
  evidence: string;
  metric?: ClaimMetric;
}

export interface VerifiedEvent extends ExtractedEvent {
  status: VerifyStatus;
  independence: "PRIMARY" | "REPRINT";
  relatedEventIds: string[];
  notes: string;
}

export interface GraphNode {
  id: string;
  kind: "company" | "event" | "document" | "alert";
  label: string;
  companyId?: string;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  rel: "HAS_EVENT" | "EXTRACTED_FROM" | "REPRINTS" | "CONTRADICTS" | "SUPERSEDES" | "ABOUT";
}

export interface Alert {
  id: string;
  eventId: string;
  companyId: string;
  severity: Severity;
  score: number;
  why: string;
  needsReview: boolean;
}

export interface PipelineLog {
  step: string;
  detail: string;
}

export interface DeskState {
  ingested: SourceDoc[];
  events: VerifiedEvent[];
  alerts: Alert[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  logs: PipelineLog[];
  cursor: number;
}
