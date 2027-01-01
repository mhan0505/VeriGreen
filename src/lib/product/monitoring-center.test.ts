import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validateWorkspace } from "./workspace.ts";
import type { AnalysisFinding, Claim, Workspace } from "./contracts.ts";
import { monitoringSummary } from "./monitoring-summary.ts";
import type { Comparison } from "./comparisons.ts";
import {
  buildCenterItems, buildCenterViews, centerCounts, centerKey, compareWithBaseline, compareCenterItems,
  exportCenterState, filterCenterViews, findingDigest, lifecycleFor, loadCenterState, parseCenterState,
  reconcileLifecycle, saveBaseline, saveCenterState, transitionLifecycle, type CenterInput, type CenterState,
} from "./monitoring-center.ts";
import { hongKongDay, type Entry } from "./monitoring.ts";

const workspace: Workspace = validateWorkspace(JSON.parse(
  readFileSync(new URL("../../../public/pilot/workspace.dev.json", import.meta.url), "utf8"),
));
const rawRun = JSON.parse(readFileSync(new URL("../../../public/pilot/analysis_result_dev.json", import.meta.url), "utf8"));
const baseRun: Comparison = {
  at: "2027-01-01T00:00:00Z", date: "2025-12-31", source: "file", documents: 5, claims: 16, stale: false, result: rawRun,
};
const claims = workspace.claims;

function input(overrides: Partial<CenterInput> & { run?: Comparison | null } = {}): CenterInput {
  const run = overrides.run === undefined ? baseRun : overrides.run ?? undefined;
  const scope = { workspace: overrides.workspace ?? workspace, claims: overrides.claims ?? claims, cutoff: overrides.cutoff ?? "2025-12-31" };
  const summary = monitoringSummary(scope.workspace, scope.claims, scope.cutoff, run ?? undefined);
  return {
    workspace: workspace, summary, claims: claims, pending: [], entries: [], day: "2027-01-02",
    bondId: "B001", cutoff: "2025-12-31", ...overrides,
  };
}

function storage(initial: Record<string, string> = {}) {
  const rows = new Map(Object.entries(initial));
  return {
    rows,
    getItem: (key: string) => rows.get(key) ?? null,
    setItem: (key: string, value: string) => { rows.set(key, value); },
  };
}

test("first visit has no baseline and never calls existing findings zero new", () => {
  const state = parseCenterState(null);
  const view = input();
  const comparison = compareWithBaseline(state, view);
  assert.deepEqual(comparison, { state: "no_baseline" });
  const items = buildCenterItems(view);
  const views = buildCenterViews(items, state, comparison);
  assert.ok(views.length > 0);
  assert.ok(views.every((item) => item.newSinceLastView === false));
  assert.ok(views.every((item) => item.lifecycle === "unclassified"));
  const counts = centerCounts(views, comparison);
  assert.equal(counts.newCount, null);
  assert.equal(counts.resolvedCount, null);
});

test("explicit baseline: second view has 0 new; one added finding is exactly 1 new; a background result does not move the baseline", () => {
  const first = input();
  let state = saveBaseline(parseCenterState(null), first, "2027-01-02T01:00:00.000Z");
  let comparison = compareWithBaseline(state, first);
  assert.equal(comparison.state, "comparable");
  if (comparison.state !== "comparable") throw new Error("expected comparable");
  assert.equal(comparison.newFindings.length, 0);
  assert.equal(comparison.resolvedFindings.length, 0);
  assert.equal(state.baselines["B001|2025-12-31"].viewedAt, "2027-01-02T01:00:00.000Z");
  assert.equal(state.baselines["B001|2025-12-31"].viewedHktDay, "2027-01-02");
  assert.ok(Object.values(state.lifecycle).every((entry) => entry.status === "seen"));

  // New comparison arrives in the background: baseline still points at the viewed result.
  const changedRun = { ...baseRun, result: { ...rawRun, findings: [...rawRun.findings, {
    id: "F-R2-new", claimIds: [claims[4].id], evidenceIds: [workspace.evidence[0].id],
    status: "CONTRADICTED" as const, alertDecision: "YES" as const, reason: "Changed", nextAction: "Review",
  }] }, at: "2027-01-02T02:00:00Z" };
  const refreshed = input({ run: changedRun });
  comparison = compareWithBaseline(state, refreshed);
  assert.equal(comparison.state, "comparable");
  if (comparison.state !== "comparable") throw new Error("expected comparable");
  assert.deepEqual(comparison.newFindings, ["F-R2-new"]);
  assert.equal(state.baselines["B001|2025-12-31"].resultAt, "2027-01-01T00:00:00Z");
  const views = buildCenterViews(buildCenterItems(refreshed), state, comparison);
  const added = views.find((item) => item.findingId === "F-R2-new");
  assert.equal(added?.newSinceLastView, true);
  assert.equal(centerCounts(views, comparison).newCount, 1);
  assert.equal(centerCounts(views, comparison).alerts, 1);
  // Saving the baseline only happens through this explicit call.
  assert.equal(compareWithBaseline(state, refreshed).state, "comparable");
  const afterExplicit = saveBaseline(state, refreshed, "2027-01-02T02:05:00.000Z");
  assert.equal(centerCounts(buildCenterViews(buildCenterItems(refreshed), afterExplicit, compareWithBaseline(afterExplicit, refreshed)), compareWithBaseline(afterExplicit, refreshed)).newCount, 0);
});

test("scope, cutoff, tenant and stale/missing comparison are not comparable", () => {
  const first = input();
  const state = saveBaseline(parseCenterState(null), first, "2027-01-02T01:00:00.000Z");
  assert.equal(compareWithBaseline(state, input({ bondId: "B002" })).state, "incomparable");
  assert.equal((compareWithBaseline(state, input({ bondId: "B002" })) as { reason: string }).reason, "scope_changed");
  assert.equal((compareWithBaseline(state, input({ cutoff: "2024-09-01" })) as { reason: string }).reason, "scope_changed");
  assert.equal((compareWithBaseline(state, input({ run: { ...baseRun, stale: true } })) as { reason: string }).reason, "no_comparison");
  assert.equal((compareWithBaseline(state, input({ run: null })) as { reason: string }).reason, "no_comparison");

  const left = storage();
  const right = storage();
  saveCenterState("tenant:a:", state, left);
  saveCenterState("tenant:b:", state, right);
  assert.ok(loadCenterState("tenant:a:", left).baselines["B001|2025-12-31"]);
  assert.equal(loadCenterState("tenant:c:", left).baselines["B001|2025-12-31"], undefined);
  assert.deepEqual(loadCenterState("tenant:a:", storage({ [centerKey("tenant:a:")]: "{broken" })), parseCenterState(null));
  assert.deepEqual(loadCenterState("tenant:a:", storage({ [centerKey("tenant:a:")]: JSON.stringify({ version: 99 }) })), parseCenterState(null));
});

test("resolved then evidence changes shows reopened; manual reopen and history stay bounded", () => {
  const view = input();
  const addedRun = { ...baseRun, result: { ...rawRun, findings: [...rawRun.findings, {
    id: "F-R2-new", claimIds: [claims[4].id], evidenceIds: [workspace.evidence[0].id],
    status: "CONTRADICTED" as const, alertDecision: "YES" as const, reason: "Changed", nextAction: "Review",
  }] } };
  const current = input({ run: addedRun });
  const items = buildCenterItems(current);
  const item = items.find((row) => row.findingId === "F-R2-new");
  assert.ok(item);
  let state: CenterState = parseCenterState(null);
  state = transitionLifecycle(state, item, "see", "2027-01-02T01:00:00.000Z");
  assert.equal(lifecycleFor(item, state).status, "seen");
  state = transitionLifecycle(state, item, "start", "2027-01-02T01:10:00.000Z");
  assert.equal(lifecycleFor(item, state).status, "in_progress");
  state = transitionLifecycle(state, item, "resolve", "2027-01-02T01:20:00.000Z", "Asked issuer");
  assert.equal(lifecycleFor(item, state).status, "resolved");
  assert.equal(state.lifecycle[item.lifecycleKey].note, "Asked issuer");
  assert.throws(() => transitionLifecycle(state, item, "start", "2027-01-02T01:30:00.000Z"), /Reopen/);

  // Same key, changed evidence digest: shown as reopened, persisted via reconcile.
  const changed = { ...item, digest: "changed-evidence-digest" };
  assert.equal(lifecycleFor(changed, state).status, "reopened");
  assert.equal(lifecycleFor(changed, state).reopenedByEvidence, true);
  const reconciled = reconcileLifecycle(state, [changed], "2027-01-02T02:00:00.000Z");
  assert.equal(reconciled.lifecycle[item.lifecycleKey].status, "reopened");
  assert.equal(reconciled.history.at(-1)?.action, "reopened");
  const reopened = transitionLifecycle(state, item, "reopen", "2027-01-02T02:10:00.000Z");
  assert.equal(reopened.lifecycle[item.lifecycleKey].status, "reopened");
  assert.equal(reopened.lifecycle[item.lifecycleKey].reopenedAt, "2027-01-02T02:10:00.000Z");
  // Going back to waiting for action does not call it new again.
  const seen = transitionLifecycle(reopened, item, "see", "2027-01-02T02:20:00.000Z");
  assert.equal(lifecycleFor(item, seen).status, "seen");
  assert.equal(hongKongDay(new Date(reopened.history.at(-1)!.at)), "2027-01-02");
});

test("priority is a deterministic lexicographic order: effective YES first, changes kept separate, ties by ID", () => {
  const run = { ...baseRun, result: { ...rawRun, findings: [...rawRun.findings, {
    id: "F-G6-yes", claimIds: [claims[4].id], evidenceIds: [workspace.evidence[0].id],
    status: "CONTRADICTED" as const, alertDecision: "YES" as const, reason: "Changed", nextAction: "Review",
  }, {
    id: "F-R1-second", claimIds: [claims[4].id], evidenceIds: [workspace.evidence[0].id],
    status: "CONTRADICTED" as const, alertDecision: "YES" as const, reason: "Changed", nextAction: "Review",
  }] } };
  const items = buildCenterItems(input({ run }));
  const sorted = [...items].sort(compareCenterItems);
  const alerts = sorted.filter((item) => item.severity === "alert");
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].findingId, "F-R1-second"); // R1 rule precedes G6
  assert.equal(alerts[1].findingId, "F-G6-yes");
  assert.equal(alerts[0].priorityRule, "PR-1");
  assert.deepEqual(alerts.map((item) => item.severity), ["alert", "alert"]);
  assert.ok(sorted.some((item) => item.severity === "review"));
  const reviewIndex = sorted.findIndex((item) => item.severity === "review");
  const alertIndex = sorted.findIndex((item) => item.severity === "alert");
  assert.ok(alertIndex < reviewIndex);
  const updateIndex = sorted.findIndex((item) => item.kind === "update");
  assert.ok(reviewIndex < updateIndex);
  assert.deepEqual([...items].sort(compareCenterItems).map((item) => item.id), sorted.map((item) => item.id));
  // Four labels stay independent: changing one field does not rewrite the others.
  const yes = alerts[0];
  assert.equal(yes.evidence, "cited");
  assert.equal(yes.debt, "linked");
  assert.equal(yes.priority, "high");
});

test("KPI items are loan observations, exclude demo/future, never claim a violation or overdue deadline", () => {
  const loan: Entry = {
    id: "loan-1", origin: "manual",
    record: {
      kind: "sll", entity: "Airport Authority", facility: "F1", title: "Energy use", unit: "MWh",
      observation: "2026-12-31", direction: "max", target: 100, published: "2026-01-01",
      source: "Loan report", url: "https://example.org/loan",
      actual: { value: 120, published: "2027-01-01", source: "Report p.1", url: "https://example.org/loan2" },
    },
  };
  const demo: Entry = { ...loan, id: "loan-demo", origin: "demo" };
  const future: Entry = { ...loan, id: "loan-future", record: { ...loan.record, published: "2027-02-01" } as typeof loan.record };
  const current = input({ entries: [loan, demo, future] });
  const items = buildCenterItems(current);
  const kpi = items.filter((item) => item.kind === "kpi");
  assert.equal(kpi.length, 1);
  assert.equal(kpi[0].detail, "outside");
  assert.equal(kpi[0].severity, "loan");
  assert.equal(kpi[0].debt, "linked");
  assert.equal(kpi[0].priority, "normal");
  assert.ok(kpi[0].priorityReasons.includes("observation_date_not_deadline"));
  assert.ok(!kpi[0].priorityReasons.some((reason) => /violation|overdue|breach/i.test(reason)));
  assert.equal(buildCenterItems(input({ entries: [loan], day: "2026-12-30" })).find((item) => item.kind === "kpi")?.detail, "upcoming");
  // Observation day reached, result not yet published: missing observation, not a breach.
  assert.equal(buildCenterItems(input({ entries: [loan], day: "2026-12-31" })).find((item) => item.kind === "kpi")?.detail, "missing");
  assert.equal(buildCenterItems(input({ entries: [loan], day: "2027-01-02" })).find((item) => item.kind === "kpi")?.detail, "outside");
  // Pending review and coverage labels stay separate from alerts.
  const pending = buildCenterItems(input({ pending: [claims[0]] }));
  assert.equal(pending.find((item) => item.kind === "review")?.severity, "review");
  const uncovered = buildCenterItems(input({ run: null }));
  assert.ok(uncovered.some((item) => item.kind === "coverage" && item.severity === "coverage"));
});

test("filters and export keep the state explainable and free of workspace text", () => {
  const view = input();
  const state = saveBaseline(parseCenterState(null), view, "2027-01-02T01:00:00.000Z");
  const comparison = compareWithBaseline(state, view);
  const views = buildCenterViews(buildCenterItems(view), state, comparison);
  assert.ok(filterCenterViews(views, { state: "active" }).length <= views.length);
  assert.ok(filterCenterViews(views, { risk: "loan" }).every((item) => item.risk === "loan"));
  assert.ok(filterCenterViews(views, { priority: "high" }).every((item) => item.priority === "high"));
  assert.equal(filterCenterViews(views, { query: "no-such-finding" }).length, 0);
  const exported = JSON.parse(exportCenterState(state));
  assert.equal(exported.schema, "verigreen-monitoring-center-v1");
  assert.equal(JSON.stringify(exported.state).includes("Airport Authority"), false);
  const digest = findingDigest(workspace, { ...baseRun.result.findings[0], alertDecision: "YES" });
  const digest2 = findingDigest(workspace, { ...baseRun.result.findings[0], alertDecision: "NO" });
  assert.notEqual(digest, digest2);
  const finding = buildCenterItems(view).find((item) => item.findingId) as ReturnType<typeof buildCenterItems>[number];
  const partial: Claim = { ...claims[0], evidenceIds: [] };
  assert.equal(buildCenterItems({ ...view, pending: [partial] }).find((item) => item.kind === "review")?.evidence, "unknown");
  assert.ok(finding.digest);
});
