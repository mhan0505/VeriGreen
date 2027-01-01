import type { ReportLocale } from "./report-locales.ts";

type Signal = { id: string; claimIds: string[]; evidenceIds: string[]; alertDecision: string; status: string };

// A generic change on exactly the same observations is a second rule hit.
// Keep every hit and decision addressable. Never collapse an alert or a different source.
export function relatedComparison<T extends Signal>(row: T, rows: T[]) {
  if (!row.id.startsWith("F-G9-") || row.alertDecision !== "NO" || row.claimIds.length !== 2 || row.evidenceIds.length < 2) return;
  return rows.find(other => /^F-R[23]-/.test(other.id) && other.status === row.status && other.alertDecision === "NO" &&
    row.claimIds.every(id => other.claimIds.includes(id)) && row.evidenceIds.every(id => other.evidenceIds.includes(id)));
}

export function comparisonReference(id: string, locale: ReportLocale) {
  return {en:`Same observations as ${id}. See that comparison for the change.`,
    vi:`Cùng dữ liệu với ${id}. Xem mức thay đổi tại phát hiện đó.`, zh:`與 ${id} 引用相同數據，變動詳見該項比較。`}[locale];
}
