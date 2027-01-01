import { findingState } from "./analysis.ts";
import type { Claim, Workspace } from "./contracts.ts";
import type { Comparison } from "./comparisons.ts";
import { assessLoan, type Entry } from "./monitoring.ts";

/** Same effective human decisions and scope on Home and in a status reply. */
export function monitoringSummary(workspace: Workspace, claims: Claim[], cutoff: string, result?: Comparison) {
  const current = result && !result.stale && result.date === (cutoff || null) ? result : undefined;
  const ids = new Set(claims.map((claim) => claim.id));
  const rows = current?.result.findings.filter(
    row => row.claimIds.length && row.claimIds.every(id => ids.has(id)),
  ) ?? [];
  const flags = [], reviews = [], updates = [];
  for (const row of rows) {
    const state = findingState(workspace, row).alertDecision;
    if (state === "YES") flags.push(row);
    else if (state === "NEEDS_REVIEW") reviews.push(row);
    else if (/^F-(?:R[123]|G9)-/.test(row.id)) updates.push(row);
  }
  return { current, flags, reviews, updates, active: [...flags, ...reviews] };
}

/** An observation date is not a contractual reporting deadline. */
export function kpiSummary(entries: Entry[], day: string) {
  const counts = { total: 0, missing: 0, outside: 0, upcoming: 0, within: 0 };
  for (const { record, origin } of entries) {
    if (record.kind !== "sll" || record.published > day || origin === "demo") continue;
    counts.total++;
    counts[assessLoan(record, day)]++;
  }
  return { ...counts, day };
}
