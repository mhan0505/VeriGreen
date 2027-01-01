/**
 * Local audit log — bounded record of the actions a reviewer took in this
 * browser (imports, claim capture, reviews, analysis runs, OCR, exports).
 *
 * Privacy: entries hold ids, counts and short labels only — never page text,
 * quotes, or PDF bytes. The log lives in localStorage on the device and has
 * its own export, separate from the evidence pack and review history.
 */
import type { Claim, Evidence, Workspace } from "./contracts.ts";
import { validInstant } from "./monitor-source.ts";
import { hongKongDay, relatedRows, reviewKey, snapshot, type MonitorState } from "./monitoring.ts";

export const AUDIT_ACTIONS = [
  "workspace.import",
  "workspace.export",
  "document.import",
  "document.update",
  "document.link",
  "document.ocr",
  "claim.capture",
  "claim.extract",
  "review.record",
  "analysis.run",
  "questions.export",
  "report.generate",
  "agent.cycle",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export type AuditEntry = {
  id: string;
  at: string;
  action: AuditAction;
  /** Short machine summary, e.g. counts or ids — never source text. */
  detail: string;
};

const STORAGE_KEY = "verigreen.audit-log.v1";
export const AUDIT_LIMIT = 500;

/** Page numbers are one-based in the desk session and may outlive the last row. */
export function auditPage<T>(items: T[], saved?: string) {
  const size = 25;
  const total = Math.ceil(items.length / size);
  const page = Math.max(1, Math.min(total, Math.floor(Number(saved)) || 1));
  const start = (page - 1) * size;
  return { page, total, start, rows: items.slice(start, start + size) };
}

export function isAuditAction(value: unknown): value is AuditAction {
  return typeof value === "string" && (AUDIT_ACTIONS as readonly string[]).includes(value);
}

function decodeLog(raw: unknown) {
  const entries: AuditEntry[] = [];
  if (!Array.isArray(raw)) return { entries, problem: true };
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Partial<AuditEntry>;
    if (
      typeof entry.id !== "string" ||
      !entry.id.trim() ||
      !validInstant(entry.at) ||
      !isAuditAction(entry.action) ||
      typeof entry.detail !== "string"
    )
      continue;
    entries.push({
      id: entry.id.slice(0, 80),
      at: entry.at,
      action: entry.action,
      detail: entry.detail.slice(0, 240),
    });
  }
  return { entries: entries.slice(-AUDIT_LIMIT), problem: entries.length !== raw.length };
}

export function parseAuditLog(raw: unknown): AuditEntry[] {
  return decodeLog(raw).entries;
}

/** Append an entry, returning the new list (caller persists via saveAuditLog). */
export function appendAuditEntry(
  log: AuditEntry[],
  input: { action: AuditAction; detail: string; at?: string; id?: string },
): AuditEntry[] {
  if (!isAuditAction(input.action)) return log;
  const at = input.at ?? new Date().toISOString();
  const id = input.id ?? `aud-${Date.parse(at).toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
  const next = [...log, { id, at, action: input.action, detail: input.detail.slice(0, 240) }];
  return next.length > AUDIT_LIMIT ? next.slice(-AUDIT_LIMIT) : next;
}

/** A missing key is normal. Preserve readable rows even when another row is corrupt. */
export function readAuditLog(prefix = ""): { entries: AuditEntry[]; problem: boolean } {
  try {
    const raw = localStorage.getItem(prefix + STORAGE_KEY);
    return raw === null ? { entries: [], problem: false } : decodeLog(JSON.parse(raw));
  } catch {
    return { entries: [], problem: true };
  }
}

export function loadAuditLog(prefix = ""): AuditEntry[] {
  return readAuditLog(prefix).entries;
}

export function saveAuditLog(log: AuditEntry[], prefix = ""): boolean {
  // Never replace a partially readable log with the smaller in-memory list.
  if (readAuditLog(prefix).problem) return false;
  try {
    localStorage.setItem(prefix + STORAGE_KEY, JSON.stringify(log.slice(-AUDIT_LIMIT)));
    return true;
  } catch {
    return false;
  }
}

/** Export shape shared by the UI download and tests. */
export function auditExport(log: AuditEntry[], format: "json" | "csv" = "json"): string {
  if (format === "json") return JSON.stringify({ schema: "verigreen-audit-v1", entries: log }, null, 2);
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const rows = ["id,at,action,detail", ...log.map((e) => [e.id, e.at, e.action, e.detail].map(escape).join(","))];
  return rows.join("\n");
}

/** Only present-day sources and their own timestamps. Action IDs cannot establish a revision. */
export function auditSources(workspace: Workspace) {
  const evidence = new Map(workspace.evidence.map(item => [item.id, item]));
  const cited = new Set<string>();
  const documents = new Map(workspace.documents.map(doc => [doc.id, {
    doc,
    ocrPages: doc.pages.filter(page => page.ocr),
    links: [] as Workspace["documentBondLinks"],
    claims: [] as Claim[],
    uncited: [] as Evidence[],
  }]));
  const claims = new Map(workspace.claims.map(claim => {
    documents.get(claim.documentId)?.claims.push(claim);
    const citations = claim.evidenceIds.flatMap(id => {
      const item = evidence.get(id);
      if (!item || item.documentId !== claim.documentId) return [];
      cited.add(id);
      return [item];
    });
    return [claim.id, { claim, citations }];
  }));
  for (const item of workspace.evidence) {
    if (!cited.has(item.id)) documents.get(item.documentId)?.uncited.push(item);
  }
  for (const link of workspace.documentBondLinks) documents.get(link.documentId)?.links.push(link);
  return {
    documents: [...documents.values()].sort((a, b) => Date.parse(b.doc.importedAt) - Date.parse(a.doc.importedAt)),
    claims,
  };
}

/** Keep superseded and finding-specific decisions. Never manufacture inherited reviews. */
export function auditDecisions(workspace: Workspace) {
  return [...workspace.reviews].sort((a, b) =>
    Date.parse(b.reviewedAt) - Date.parse(a.reviewedAt) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
  );
}

/** Older notes can outlive the record or comparison set that the reviewer saw. */
export function auditNotes(workspace: Workspace, state: MonitorState, cutoff = hongKongDay()) {
  if (!state.reviews.length) return [];
  const rows = snapshot(workspace, state.entries, cutoff);
  const revisions = new Set(state.reviews.map(review => review.revision.split("|")[0]));
  const targets = new Map(rows.filter(row => revisions.has(row.revision)).map(row =>
    [reviewKey(row, relatedRows(rows, row)), row],
  ));
  return state.reviews.map(review => ({ review, target: targets.get(review.revision) }))
    .sort((a, b) => Date.parse(b.review.at) - Date.parse(a.review.at));
}
