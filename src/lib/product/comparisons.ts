import type { AnalysisResult, Workspace } from './contracts.ts';
import type { AnalysisRecord } from './storage.ts';
import { repeatedSignal } from './follow-up.ts';

export const exampleDates = ['2023-01-15', '2024-09-01', '2025-12-31'] as const;

export function savedDate(record: AnalysisRecord) {
  return record.asOfDate === undefined
    ? /^run-dev-replay-(\d{4}-\d{2}-\d{2})$/.exec(record.requestId)?.[1]
    : record.asOfDate;
}

/** Same inclusion rule as the graph request. An undated document stays readable. */
export function comparisonScope(workspace: Workspace, cutoff: string | null) {
  const included = new Set(workspace.documents.filter(doc => !cutoff ||
    (doc.publicationDate !== null && doc.publicationDate <= cutoff)).map(doc => doc.id));
  const claims = workspace.claims.filter(row => included.has(row.documentId));
  return { included, claims, excluded: workspace.documents.length - included.size };
}

export type Comparison = {
  at: string; date: string | null | undefined; result: AnalysisResult; source: string;
  documents: number; claims: number; recordId?: string; stale: boolean;
};

export function previousComparison(records: AnalysisRecord[], id?: string) {
  const index = records.findIndex(row => row.resultId === id);
  const run = records[index];
  if (!run || !run.inputHash || savedDate(run) === undefined) return;
  // Fixed replay files predate engine metadata. Live results need a known engine.
  const engine = run.result.engine;
  if (run.source === 'http' && (!engine?.name || !engine.version || typeof engine.genericApplied !== 'boolean')) return;
  return records.slice(index + 1).find(row => row.inputHash === run.inputHash &&
    savedDate(row) === savedDate(run) && row.source === run.source &&
    row.result.engine?.name === run.result.engine?.name &&
    row.result.engine?.version === run.result.engine?.version &&
    row.result.engine?.genericApplied === run.result.engine?.genericApplied);
}

/** Diff machine signals only. A disappearing signal is not a human resolution. */
export function signalChanges(current: AnalysisResult, prior: AnalysisResult) {
  const before = new Map(prior.findings.map(row => [row.id, row]));
  let added = 0, changed = 0;
  for (const row of current.findings) {
    const previous = before.get(row.id);
    if (!previous) added++;
    else if (!repeatedSignal(row, [previous])) changed++;
    before.delete(row.id);
  }
  return { added, changed, absent: before.size };
}

export function comparisonTime(value: string) {
  return new Date(Date.parse(value) + 8 * 3600_000).toISOString().slice(0, 19).replace('T', ' ') + ' HKT';
}
