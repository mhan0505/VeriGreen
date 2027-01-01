/**
 * Monitoring centre — pure client-side logic.
 *
 * - A "last viewed" baseline is a snapshot for one (tenant, bond scope, cutoff).
 *   It is saved only by an explicit human action, never by a background refresh.
 * - Lifecycle state is separate from findings and never changes evidence or
 *   review decisions.
 * - Priority is a deterministic lexicographic tuple. There is no model score.
 * - No network or Node-only APIs are imported here.
 */
import type { AnalysisFinding, Claim, Workspace } from "./contracts.ts";
import { assessLoan, hongKongDay, type Entry } from "./monitoring.ts";
import { findingState } from "./analysis.ts";

export const CENTER_KEY = "verigreen.monitoring-center.v1";
export const centerKey = (prefix = "") => `${prefix}${CENTER_KEY}`;
export const CENTER_VERSION = 1;
const MAX_HISTORY = 300;
const MAX_BASELINES = 24;

export type CenterPriority = "urgent" | "high" | "normal" | "low";
export type LifecycleStatus = "new" | "seen" | "in_progress" | "resolved" | "reopened";
export type CenterSeverity = "alert" | "review" | "change" | "loan" | "source" | "coverage";
export type EvidenceQuality = "cited" | "partial" | "unknown" | "not_applicable";
export type DebtRelevance = "linked" | "issuer" | "none";
export type RiskArea =
  | "allocation"
  | "impact"
  | "financing"
  | "measurement"
  | "governance"
  | "disclosure"
  | "loan"
  | "source"
  | "coverage";

export type CenterItem = {
  id: string;
  lifecycleKey: string;
  kind: "finding" | "review" | "update" | "kpi" | "service" | "coverage";
  findingId?: string;
  claimId?: string;
  title: string;
  entity: string;
  bondId: string | null;
  bondName: string;
  issuerId: string | null;
  risk: RiskArea;
  severity: CenterSeverity;
  evidence: EvidenceQuality;
  debt: DebtRelevance;
  priority: CenterPriority;
  priorityRule: string;
  priorityReasons: string[];
  digest: string;
  observedAt: string | null;
  detail: string;
  action: { type: "finding" | "review" | "monitor" | "system" | "source"; id?: string };
};

export type FindingSnapshot = { digest: string; alertDecision: string; rule: string };

export type Baseline = {
  bondId: string;
  cutoff: string;
  viewedAt: string;
  viewedHktDay: string;
  resultAt: string | null;
  resultDigest: string;
  findings: Record<string, FindingSnapshot>;
  updates: Record<string, string>;
};

export type LifecycleEntry = {
  status: LifecycleStatus;
  firstSeenAt: string;
  lastSeenAt: string;
  digest: string;
  resolvedAt?: string;
  reopenedAt?: string;
  note?: string;
};

export type HistoryEntry = {
  at: string;
  hktDay: string;
  key: string;
  action: LifecycleStatus | "baseline_saved";
  note?: string;
};

export type CenterState = {
  version: 1;
  baselines: Record<string, Baseline>;
  lifecycle: Record<string, LifecycleEntry>;
  history: HistoryEntry[];
};

export type BaselineComparison =
  | { state: "no_baseline" }
  | { state: "incomparable"; reason: "stale" | "no_comparison" | "scope_changed"; detail?: string }
  | {
      state: "comparable";
      baseline: Baseline;
      newFindings: string[];
      changedFindings: string[];
      resolvedFindings: string[];
      newUpdates: string[];
    };

export type CenterView = CenterItem & {
  lifecycle: LifecycleStatus | "unclassified";
  lifecycleEntry?: LifecycleEntry;
  newSinceLastView: boolean;
  changedSinceLastView: boolean;
};

export const emptyCenterState = (): CenterState => ({ version: 1, baselines: {}, lifecycle: {}, history: [] });

const hashText = (value: string) => {
  let left = 2166136261;
  let right = 0;
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    left = Math.imul(left ^ code, 16777619);
    right = Math.imul(right, 33) ^ code;
  }
  return `${value.length}:${left >>> 0}:${right >>> 0}`;
};

const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as Record<string, unknown>).sort().map((key) =>
      `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
};

function scopeKey(bondId: string, cutoff: string) {
  return `${bondId || "all"}|${cutoff || "document"}`;
}

function riskForFinding(id: string): RiskArea {
  const rule = /^F-([A-Z]\d+)-/.exec(id)?.[1] ?? "";
  if (rule === "R1" || rule === "R2" || rule === "G9") return "allocation";
  if (rule === "R3") return "impact";
  if (rule === "R4") return "financing";
  if (rule === "G8") return "governance";
  if (rule === "G6") return "measurement";
  if (rule === "G1" || rule === "G2" || rule === "G3") return "measurement";
  if (rule === "G4" || rule === "G5" || rule === "G7") return "disclosure";
  return "disclosure";
}

function ruleOrder(findingId: string): number {
  const rule = /^F-([A-Z]\d+)-/.exec(findingId)?.[1] ?? "";
  if (rule === "R1" || rule === "R2") return 0;
  if (rule === "R4" || rule === "G8") return 1;
  if (rule === "R3" || rule === "G6") return 2;
  if (rule === "G9") return 3;
  if (rule === "G1" || rule === "G2" || rule === "G3") return 4;
  if (rule === "G4" || rule === "G5" || rule === "G7") return 5;
  return 6;
}

function evidenceForClaim(claim: Claim | undefined, row?: AnalysisFinding): EvidenceQuality {
  if (row) {
    if (!row.claimIds.length) return "unknown";
    if (row.evidenceIds.length && claim?.evidenceIds.length) return "cited";
    return claim?.evidenceIds.length ? "partial" : "unknown";
  }
  if (!claim) return "unknown";
  return claim.evidenceIds.length ? "cited" : "unknown";
}

/** Evidence digest only: human review decisions are stored elsewhere and do not alter evidence. */
export function findingDigest(workspace: Workspace, row: AnalysisFinding): string {
  const claims = row.claimIds.map((id) => workspace.claims.find((claim) => claim.id === id));
  const evidence = row.evidenceIds.map((id) => workspace.evidence.find((item) => item.id === id));
  return hashText(canonical({
    id: row.id,
    status: row.status,
    alertDecision: row.alertDecision,
    reason: row.reason,
    nextAction: row.nextAction,
    claims: claims.map((claim) => claim && {
      id: claim.id, text: claim.text, valueRaw: claim.valueRaw, unit: claim.unit,
      period: claim.reportingPeriod, bondId: claim.bondId, documentId: claim.documentId,
      evidenceIds: claim.evidenceIds, metric: claim.metricName, scope: claim.scope,
    }),
    evidence: evidence.map((item) => item && {
      id: item.id, documentId: item.documentId, page: item.page, quote: item.quote,
    }),
  }));
}

export type CenterInput = {
  workspace: Workspace;
  summary: {
    current?: { at?: string; date?: string | null };
    flags: AnalysisFinding[];
    reviews: AnalysisFinding[];
    updates: AnalysisFinding[];
  };
  claims: Claim[];
  pending: Claim[];
  entries: Entry[];
  day: string;
  bondId: string;
  cutoff: string;
  serviceFailures?: { name: string; outcome: string; at?: string }[];
};

export function buildCenterItems(input: CenterInput): CenterItem[] {
  const { workspace, summary, pending, entries, day, bondId, serviceFailures = [] } = input;
  const selectedBond = bondId && bondId !== "all"
    ? workspace.bonds.find((bond) => bond.id === bondId)
    : undefined;
  const selectedIssuer = selectedBond
    ? workspace.issuers.find((issuer) => issuer.id === selectedBond.issuerId)
    : undefined;
  const issuerName = (id: string | null | undefined) =>
    workspace.issuers.find((issuer) => issuer.id === id)?.legalName ?? "";
  const bondName = (id: string | null | undefined) =>
    workspace.bonds.find((bond) => bond.id === id)?.name ?? "";
  const claimById = new Map(workspace.claims.map((claim) => [claim.id, claim]));
  const items: CenterItem[] = [];
  const observedAt = summary.current?.at ?? null;

  function addFinding(row: AnalysisFinding, kind: "finding" | "update") {
    const claims = row.claimIds.map((id) => claimById.get(id)).filter(Boolean) as Claim[];
    const first = claims[0];
    if (!first) return;
    const bond = first.bondId;
    const entity = issuerName(first.issuerId) || first.issuerId;
    const state = findingState(workspace, row);
    const evidence = evidenceForClaim(first, row);
    const key = `${kind}:${bondId || "all"}:${row.id}`;
    const isUpdate = kind === "update";
    const isYes = !isUpdate && state.alertDecision === "YES";
    const priority: CenterPriority = isUpdate ? "low" : isYes ? "high" : "normal";
    const priorityRule = isUpdate ? "PR-5" : isYes ? "PR-1" : "PR-2";
    const reasons = isUpdate
      ? ["reported_change", "separate_from_alerts"]
      : [
          isYes ? "effective_yes" : "needs_review",
          evidence === "cited" ? "cited_evidence" : "partial_evidence",
          bond ? "bond_linked" : "issuer_level",
          `rule_${/^F-([A-Z]\d+)-/.exec(row.id)?.[1] ?? "other"}`,
        ];
    items.push({
      id: key, lifecycleKey: key, kind, findingId: row.id,
      title: row.id, entity, bondId: bond, bondName: bondName(bond), issuerId: first.issuerId,
      risk: riskForFinding(row.id), severity: isUpdate ? "change" : isYes ? "alert" : "review",
      evidence, debt: bond ? "linked" : "issuer", priority, priorityRule, priorityReasons: reasons,
      digest: findingDigest(workspace, row), observedAt,
      detail: "finding",
      action: { type: "finding", id: row.id },
    });
  }

  for (const row of summary.flags) addFinding(row, "finding");
  for (const row of summary.reviews) addFinding(row, "finding");
  for (const row of summary.updates) addFinding(row, "update");

  // Claims waiting for human review. They are not alerts yet.
  for (const claim of pending) {
    const key = `review:${bondId || "all"}:${claim.id}`;
    const evidence: EvidenceQuality = claim.evidenceIds.length ? "cited" : "unknown";
    items.push({
      id: key, lifecycleKey: key, kind: "review", claimId: claim.id,
      title: claim.text.slice(0, 180), entity: issuerName(claim.issuerId) || claim.issuerId,
      bondId: claim.bondId, bondName: bondName(claim.bondId), issuerId: claim.issuerId,
      risk: "disclosure", severity: "review", evidence,
      debt: claim.bondId ? "linked" : "issuer", priority: "normal", priorityRule: "PR-4",
      priorityReasons: ["pending_human_review", evidence === "cited" ? "cited_evidence" : "evidence_unknown"],
      digest: hashText(canonical([claim.id, claim.documentId, claim.text, claim.valueRaw, claim.evidenceIds])),
      observedAt: claim.createdAt, detail: "review",
      action: { type: "review", id: claim.id },
    });
  }

  // Loan KPI observations. Observation date is not a contractual due date; never call these overdue.
  for (const { record, origin } of entries) {
    if (record.kind !== "sll" || origin === "demo" || record.published > day) continue;
    const status = assessLoan(record, day);
    if (status === "within") continue;
    const matchesIssuer = !!selectedIssuer &&
      record.entity.trim().toLowerCase() === selectedIssuer.legalName.trim().toLowerCase();
    if (selectedBond && !matchesIssuer) continue;
    const bond = selectedBond ?? workspace.bonds.find((candidate) =>
      issuerName(candidate.issuerId).trim().toLowerCase() === record.entity.trim().toLowerCase());
    const key = `kpi:${bondId || "all"}:${record.entity}:${record.facility}:${record.observation}`;
    const priority: CenterPriority = status === "upcoming" ? "low" : "normal";
    items.push({
      id: key, lifecycleKey: key, kind: "kpi", title: record.facility,
      entity: record.entity, bondId: bond?.id ?? null, bondName: bond?.name ?? "",
      issuerId: bond?.issuerId ?? null,
      risk: "loan", severity: "loan", evidence: "cited",
      debt: "linked", priority, priorityRule: status === "upcoming" ? "PR-3" : "PR-3",
      priorityReasons: [
        status === "outside" ? "kpi_outside_target" : status === "missing" ? "kpi_observation_missing" : "kpi_observation_upcoming",
        "observation_date_not_deadline",
        "loan_linked",
      ],
      digest: hashText(canonical([record.entity, record.facility, record.target, record.direction,
        record.unit, record.observation, record.actual])),
      observedAt: record.actual?.published ?? record.observation,
      detail: status,
      action: { type: "monitor" },
    });
  }

  // Source/service failures are data-quality items, never "no alerts".
  for (const failure of serviceFailures) {
    const key = `service:${failure.name}`;
    items.push({
      id: key, lifecycleKey: key, kind: "service", title: failure.name,
      entity: "", bondId: null, bondName: "", issuerId: null,
      risk: "source", severity: "source", evidence: "not_applicable",
      debt: "none", priority: "low", priorityRule: "PR-6",
      priorityReasons: ["source_not_checked", failure.outcome],
      digest: hashText(`${failure.name}:${failure.outcome}:${failure.at ?? ""}`),
      observedAt: failure.at ?? null, detail: failure.outcome,
      action: { type: "system" },
    });
  }

  // Assets with no cited claims yet: visibility of coverage, not a risk conclusion.
  const bonds = selectedBond ? [selectedBond] : workspace.bonds;
  // "Checked" means a cited claim exists in the current comparison for this cutoff.
  // Without a current result no bond counts as checked.
  const checkedBondIds = new Set(
    summary.current ? input.claims.map((claim) => claim.bondId).filter(Boolean) : [],
  );
  for (const bond of bonds) {
    if (checkedBondIds.has(bond.id)) continue;
    const key = `coverage:${bondId || "all"}:${bond.id}`;
    items.push({
      id: key, lifecycleKey: key, kind: "coverage", title: bond.name,
      entity: issuerName(bond.issuerId), bondId: bond.id, bondName: bond.name, issuerId: bond.issuerId,
      risk: "coverage", severity: "coverage", evidence: "unknown",
      debt: "linked", priority: "low", priorityRule: "PR-7",
      priorityReasons: ["asset_not_checked"],
      digest: hashText(`${bond.id}:${bond.isin}`), observedAt: null, detail: "not_checked",
      action: { type: "review" },
    });
  }
  return items;
}

/** Lexicographic, total order. Ties always resolve by stable ID. */
export function compareCenterItems(a: CenterItem, b: CenterItem): number {
  const alertA = a.severity === "alert" ? 0 : a.severity === "review" ? 1 : a.severity === "loan" ? 2 : a.severity === "change" ? 3 : 4;
  const alertB = b.severity === "alert" ? 0 : b.severity === "review" ? 1 : b.severity === "loan" ? 2 : b.severity === "change" ? 3 : 4;
  if (alertA !== alertB) return alertA - alertB;
  const ruleA = a.findingId ? ruleOrder(a.findingId) : a.kind === "kpi" ? 10 : 20;
  const ruleB = b.findingId ? ruleOrder(b.findingId) : b.kind === "kpi" ? 10 : 20;
  if (ruleA !== ruleB) return ruleA - ruleB;
  const evidenceA = a.evidence === "cited" ? 0 : a.evidence === "partial" ? 1 : 2;
  const evidenceB = b.evidence === "cited" ? 0 : b.evidence === "partial" ? 1 : 2;
  if (evidenceA !== evidenceB) return evidenceA - evidenceB;
  const debtA = a.debt === "linked" ? 0 : a.debt === "issuer" ? 1 : 2;
  const debtB = b.debt === "linked" ? 0 : b.debt === "issuer" ? 1 : 2;
  if (debtA !== debtB) return debtA - debtB;
  const dateA = a.observedAt ?? "";
  const dateB = b.observedAt ?? "";
  if (dateA !== dateB) return dateB.localeCompare(dateA);
  const priority = { urgent: 0, high: 1, normal: 2, low: 3 };
  if (priority[a.priority] !== priority[b.priority]) return priority[a.priority] - priority[b.priority];
  return a.id.localeCompare(b.id);
}

function snapshotForSummary(input: CenterInput) {
  const findings: Record<string, FindingSnapshot> = {};
  const updates: Record<string, string> = {};
  for (const row of [...input.summary.flags, ...input.summary.reviews]) {
    findings[row.id] = {
      digest: findingDigest(input.workspace, row),
      alertDecision: findingState(input.workspace, row).alertDecision,
      rule: /^F-([A-Z]\d+)-/.exec(row.id)?.[1] ?? "other",
    };
  }
  for (const row of input.summary.updates) updates[row.id] = findingDigest(input.workspace, row);
  const resultDigest = hashText(canonical({ findings, updates }));
  return { findings, updates, resultDigest };
}

function comparableResult(input: CenterInput) {
  if (!input.summary.current) return { ok: false as const, reason: "no_comparison" as const };
  return { ok: true as const };
}

/** Compare current result with the saved baseline for this exact tenant scope/cutoff. */
export function compareWithBaseline(state: CenterState, input: CenterInput): BaselineComparison {
  const key = scopeKey(input.bondId, input.cutoff);
  const baseline = state.baselines[key];
  if (!baseline) {
    return Object.keys(state.baselines).length
      ? { state: "incomparable", reason: "scope_changed" }
      : { state: "no_baseline" };
  }
  if (baseline.bondId !== input.bondId || baseline.cutoff !== input.cutoff)
    return { state: "incomparable", reason: "scope_changed" };
  const current = comparableResult(input);
  if (!current.ok) return { state: "incomparable", reason: current.reason };
  const snap = snapshotForSummary(input);
  const baselineFindingKeys = Object.keys(baseline.findings);
  const currentFindingKeys = Object.keys(snap.findings);
  const newFindings = currentFindingKeys.filter((id) => !baseline.findings[id]);
  const changedFindings = currentFindingKeys.filter((id) =>
    baseline.findings[id] && baseline.findings[id].digest !== snap.findings[id].digest);
  const resolvedFindings = baselineFindingKeys.filter((id) => !snap.findings[id]);
  const newUpdates = Object.keys(snap.updates).filter((id) => !baseline.updates[id]);
  return { state: "comparable", baseline, newFindings, changedFindings, resolvedFindings, newUpdates };
}

/** Save the currently visible result as the viewing baseline. Only call from an explicit action. */
export function saveBaseline(state: CenterState, input: CenterInput, viewedAt = new Date().toISOString()): CenterState {
  const day = hongKongDay(new Date(viewedAt));
  if (!input.summary.current) return state;
  const snap = snapshotForSummary(input);
  const key = scopeKey(input.bondId, input.cutoff);
  const baseline: Baseline = {
    bondId: input.bondId, cutoff: input.cutoff, viewedAt, viewedHktDay: day,
    resultAt: input.summary.current.at ?? null, resultDigest: snap.resultDigest,
    findings: snap.findings, updates: snap.updates,
  };
  const baselines = { ...state.baselines, [key]: baseline };
  const allKeys = Object.keys(baselines);
  if (allKeys.length > MAX_BASELINES) {
    const oldest = allKeys
      .filter((candidate) => candidate !== key)
      .sort((a, b) => (baselines[a].viewedAt ?? "").localeCompare(baselines[b].viewedAt ?? ""))[0];
    if (oldest) delete baselines[oldest];
  }
  // Marking viewed is explicit: current findings become "seen" (not future ones).
  const lifecycle = { ...state.lifecycle };
  const history = [...state.history];
  const items = buildCenterItems(input).filter((item) => item.kind === "finding");
  for (const item of items) {
    const prior = lifecycle[item.lifecycleKey];
    if (!prior) {
      lifecycle[item.lifecycleKey] = {
        status: "seen", firstSeenAt: viewedAt, lastSeenAt: viewedAt, digest: item.digest,
      };
      history.push({ at: viewedAt, hktDay: day, key: item.lifecycleKey, action: "seen" });
    } else if (prior.status === "reopened") {
      lifecycle[item.lifecycleKey] = { ...prior, status: "seen", lastSeenAt: viewedAt, digest: item.digest };
      history.push({ at: viewedAt, hktDay: day, key: item.lifecycleKey, action: "seen" });
    }
  }
  history.push({ at: viewedAt, hktDay: day, key, action: "baseline_saved" });
  return { ...state, baselines, lifecycle, history: history.slice(-MAX_HISTORY) };
}

export type LifecycleAction = "see" | "start" | "resolve" | "reopen";

export function transitionLifecycle(
  state: CenterState,
  item: Pick<CenterItem, "lifecycleKey" | "digest">,
  action: LifecycleAction,
  at = new Date().toISOString(),
  note = "",
): CenterState {
  const day = hongKongDay(new Date(at));
  const prior = state.lifecycle[item.lifecycleKey];
  const now = { firstSeenAt: prior?.firstSeenAt ?? at, lastSeenAt: at, digest: item.digest };
  let entry: LifecycleEntry;
  const status: Record<LifecycleAction, LifecycleStatus> = { see: "seen", start: "in_progress", resolve: "resolved", reopen: "reopened" };
  if (action === "see") {
    if (prior?.status === "resolved") throw new Error("Use reopen for a resolved item");
    entry = { ...now, status: "seen" };
  } else if (action === "start") {
    if (prior?.status === "resolved") throw new Error("Reopen before starting work");
    entry = { ...now, status: "in_progress", ...(prior?.resolvedAt ? { resolvedAt: prior.resolvedAt } : {}) };
  } else if (action === "resolve") {
    entry = { ...now, status: "resolved", resolvedAt: at };
  } else {
    if (prior && prior.status !== "resolved" && prior.status !== "reopened") throw new Error("Only resolved items can be reopened");
    entry = { ...now, status: "reopened", reopenedAt: at };
  }
  if (note.trim()) entry.note = note.trim().slice(0, 400);
  const history = [...state.history, { at, hktDay: day, key: item.lifecycleKey, action: entry.status, ...(note ? { note: note.slice(0, 400) } : {}) }];
  return {
    ...state,
    lifecycle: { ...state.lifecycle, [item.lifecycleKey]: entry },
    history: history.slice(-MAX_HISTORY),
  };
}

/** If a resolved item's evidence changed, show it as reopened without mutating stored state on render. */
export function lifecycleFor(item: CenterItem, state: CenterState): { status: LifecycleStatus | "unclassified"; entry?: LifecycleEntry; reopenedByEvidence: boolean } {
  const entry = state.lifecycle[item.lifecycleKey];
  if (!entry) return { status: "unclassified", reopenedByEvidence: false };
  if (entry.status === "resolved" && entry.digest !== item.digest) {
    return { status: "reopened", entry, reopenedByEvidence: true };
  }
  return { status: entry.status, entry, reopenedByEvidence: false };
}

/** Reconcile evidence-driven reopenings into state (call before saving/exporting actions). */
export function reconcileLifecycle(state: CenterState, items: CenterItem[], at = new Date().toISOString()): CenterState {
  let next = state;
  for (const item of items) {
    const entry = next.lifecycle[item.lifecycleKey];
    if (!entry || entry.status !== "resolved" || entry.digest === item.digest) continue;
    next = transitionLifecycle(next, item, "reopen", at, "Evidence changed since resolution");
  }
  return next;
}

export function buildCenterViews(items: CenterItem[], state: CenterState, baseline: BaselineComparison): CenterView[] {
  const newFindings = new Set(baseline.state === "comparable" ? baseline.newFindings : []);
  const changedFindings = new Set(baseline.state === "comparable" ? baseline.changedFindings : []);
  return items
    .map((item) => {
      const lifecycle = lifecycleFor(item, state);
      return {
        ...item,
        lifecycle: lifecycle.status,
        lifecycleEntry: lifecycle.entry,
        newSinceLastView: item.kind === "finding" && newFindings.has(item.findingId ?? ""),
        changedSinceLastView: item.kind === "finding" && changedFindings.has(item.findingId ?? ""),
      };
    })
    .sort(compareCenterItems);
}

export function filterCenterViews(
  views: CenterView[],
  filter: { state?: string; risk?: string; priority?: string; bondId?: string; query?: string },
): CenterView[] {
  const query = filter.query?.trim().toLowerCase() ?? "";
  return views.filter((item) => {
    if (filter.state === "active" && ["resolved"].includes(item.lifecycle)) return false;
    if (filter.state === "new" && !item.newSinceLastView && item.lifecycle !== "new") return false;
    if (filter.state && !["active", "new", "all"].includes(filter.state) && item.lifecycle !== filter.state) return false;
    if (filter.risk && filter.risk !== "all" && item.risk !== filter.risk) return false;
    if (filter.priority && filter.priority !== "all" && item.priority !== filter.priority) return false;
    if (filter.bondId && filter.bondId !== "all" && item.bondId !== filter.bondId && item.bondId !== null) return false;
    if (query && !`${item.title} ${item.findingId ?? ""} ${item.entity} ${item.bondName} ${item.detail}`.toLowerCase().includes(query)) return false;
    return true;
  });
}

export function centerCounts(views: CenterView[], baseline: BaselineComparison) {
  return {
    total: views.length,
    active: views.filter((item) => item.lifecycle !== "resolved").length,
    alerts: views.filter((item) => item.severity === "alert" && item.lifecycle !== "resolved").length,
    reviews: views.filter((item) => item.severity === "review" && item.lifecycle !== "resolved").length,
    loans: views.filter((item) => item.kind === "kpi" && item.lifecycle !== "resolved").length,
    service: views.filter((item) => item.kind === "service").length,
    coverage: views.filter((item) => item.kind === "coverage").length,
    newCount: baseline.state === "comparable"
      ? baseline.newFindings.length + baseline.changedFindings.length
      : null,
    resolvedCount: baseline.state === "comparable" ? baseline.resolvedFindings.length : null,
  };
}

export function parseCenterState(input: unknown): CenterState {
  if (!input || typeof input !== "object" || Array.isArray(input)) return emptyCenterState();
  const raw = input as Partial<CenterState>;
  if (raw.version !== CENTER_VERSION) return emptyCenterState();
  const state = emptyCenterState();
  if (raw.baselines && typeof raw.baselines === "object" && !Array.isArray(raw.baselines)) {
    for (const [key, value] of Object.entries(raw.baselines)) {
      if (!value || typeof value !== "object") continue;
      const entry = value as Partial<Baseline>;
      if (typeof entry.bondId !== "string" || typeof entry.cutoff !== "string" ||
          typeof entry.viewedAt !== "string" || Number.isNaN(Date.parse(entry.viewedAt)) ||
          !entry.findings || typeof entry.findings !== "object" || Array.isArray(entry.findings)) continue;
      const findings: Record<string, FindingSnapshot> = {};
      let valid = true;
      for (const [id, snapshot] of Object.entries(entry.findings)) {
        if (!snapshot || typeof snapshot !== "object" || typeof (snapshot as FindingSnapshot).digest !== "string") {
          valid = false; break;
        }
        findings[id] = {
          digest: String((snapshot as FindingSnapshot).digest),
          alertDecision: String((snapshot as FindingSnapshot).alertDecision ?? ""),
          rule: String((snapshot as FindingSnapshot).rule ?? ""),
        };
      }
      const updates: Record<string, string> = {};
      if (entry.updates && typeof entry.updates === "object" && !Array.isArray(entry.updates)) {
        for (const [id, digest] of Object.entries(entry.updates)) {
          if (typeof digest !== "string") { valid = false; break; }
          updates[id] = digest;
        }
      }
      if (!valid) continue;
      state.baselines[key] = {
        bondId: entry.bondId, cutoff: entry.cutoff, viewedAt: entry.viewedAt,
        viewedHktDay: typeof entry.viewedHktDay === "string" ? entry.viewedHktDay : hongKongDay(new Date(entry.viewedAt)),
        resultAt: typeof entry.resultAt === "string" ? entry.resultAt : null,
        resultDigest: typeof entry.resultDigest === "string" ? entry.resultDigest : "",
        findings, updates,
      };
    }
  }
  if (raw.lifecycle && typeof raw.lifecycle === "object" && !Array.isArray(raw.lifecycle)) {
    const statuses: LifecycleStatus[] = ["new", "seen", "in_progress", "resolved", "reopened"];
    for (const [key, value] of Object.entries(raw.lifecycle)) {
      if (!value || typeof value !== "object") continue;
      const entry = value as Partial<LifecycleEntry>;
      if (!statuses.includes(entry.status as LifecycleStatus)) continue;
      if (typeof entry.firstSeenAt !== "string" || typeof entry.lastSeenAt !== "string" || typeof entry.digest !== "string") continue;
      state.lifecycle[key] = {
        status: entry.status as LifecycleStatus,
        firstSeenAt: entry.firstSeenAt, lastSeenAt: entry.lastSeenAt, digest: entry.digest,
        ...(typeof entry.resolvedAt === "string" ? { resolvedAt: entry.resolvedAt } : {}),
        ...(typeof entry.reopenedAt === "string" ? { reopenedAt: entry.reopenedAt } : {}),
        ...(typeof entry.note === "string" ? { note: entry.note.slice(0, 400) } : {}),
      };
    }
  }
  if (Array.isArray(raw.history)) {
    state.history = raw.history.filter((row) => row && typeof row === "object" &&
      typeof (row as HistoryEntry).at === "string" && typeof (row as HistoryEntry).key === "string" &&
      typeof (row as HistoryEntry).action === "string").slice(-MAX_HISTORY) as HistoryEntry[];
  }
  return state;
}

export function loadCenterState(prefix = "", storage: Pick<Storage, "getItem"> | undefined = typeof window === "undefined" ? undefined : window.localStorage): CenterState {
  if (!storage) return emptyCenterState();
  try {
    const raw = storage.getItem(centerKey(prefix));
    return raw ? parseCenterState(JSON.parse(raw)) : emptyCenterState();
  } catch {
    return emptyCenterState();
  }
}

export function saveCenterState(prefix = "", state: CenterState, storage: Pick<Storage, "setItem"> | undefined = typeof window === "undefined" ? undefined : window.localStorage): boolean {
  if (!storage) return false;
  try {
    storage.setItem(centerKey(prefix), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function exportCenterState(state: CenterState) {
  return JSON.stringify({ schema: "verigreen-monitoring-center-v1", exportedAt: new Date().toISOString(), state }, null, 2);
}

export type ServiceEvent = {
  id: string;
  title: string;
  summary: string;
  source_url: string;
  published_at: string | null;
  first_seen_at: string;
  last_seen_at: string;
  first_seen_hkt: string;
  status: LifecycleStatus;
  priority: CenterPriority;
  priority_rule: string;
  priority_reasons: string[];
  provenance: Record<string, unknown>;
};
