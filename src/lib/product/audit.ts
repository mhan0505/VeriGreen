/**
 * Local audit log — append-only record of the actions a reviewer took in this
 * browser (imports, claim capture, reviews, analysis runs, OCR, exports).
 *
 * Privacy: entries hold ids, counts and short labels only — never page text,
 * quotes, or PDF bytes. The log lives in localStorage on the device and is
 * included in the exported evidence pack only when the reviewer exports it.
 */

export const AUDIT_ACTIONS = [
  "workspace.import",
  "workspace.export",
  "document.import",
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
const MAX_ENTRIES = 500;

export function isAuditAction(value: unknown): value is AuditAction {
  return typeof value === "string" && (AUDIT_ACTIONS as readonly string[]).includes(value);
}

export function parseAuditLog(raw: unknown): AuditEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: AuditEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Partial<AuditEntry>;
    if (
      typeof entry.id !== "string" ||
      typeof entry.at !== "string" ||
      Number.isNaN(Date.parse(entry.at)) ||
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
  return entries.slice(-MAX_ENTRIES);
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
  return next.length > MAX_ENTRIES ? next.slice(next.length - MAX_ENTRIES) : next;
}

export function loadAuditLog(prefix = ""): AuditEntry[] {
  try {
    const raw = localStorage.getItem(prefix + STORAGE_KEY);
    if (!raw) return [];
    return parseAuditLog(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveAuditLog(log: AuditEntry[], prefix = ""): void {
  try {
    localStorage.setItem(prefix + STORAGE_KEY, JSON.stringify(log.slice(-MAX_ENTRIES)));
  } catch {
    /* Storage unavailable: the session log still lives in memory. */
  }
}

/** Export shape shared by the UI download and tests. */
export function auditExport(log: AuditEntry[], format: "json" | "csv" = "json"): string {
  if (format === "json") return JSON.stringify({ schema: "verigreen-audit-v1", entries: log }, null, 2);
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const rows = ["id,at,action,detail", ...log.map((e) => [e.id, e.at, e.action, e.detail].map(escape).join(","))];
  return rows.join("\n");
}
