import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { followUpRows, repeatedSignal, financingQuestion } from "./follow-up.ts";
import type { AnalysisResult, Workspace } from "./contracts.ts";

const workspace: Workspace = JSON.parse(readFileSync(new URL("../../../engine/05_Product_Bridge/workspace_dev.json", import.meta.url), "utf8"));
const { findings }: AnalysisResult = JSON.parse(readFileSync(new URL("../../../public/pilot/analysis_result_dev.json", import.meta.url), "utf8"));
test("issuer draft only references the open question, never mixes issuers", () => {
  const rows = followUpRows(workspace, findings);
  assert.deepEqual(rows.map(row => row.id), ["F-R4-B001"]);
  assert.ok(rows[0].references.length > 0);
  const changed = structuredClone(workspace);
  const id = findings.find(f => f.id === rows[0].id)!.claimIds[0];
  changed.claims.find(c => c.id === id)!.issuerId = "other";
  assert.equal(followUpRows(changed, findings).length, 0);
});
test("repeat requires identical signal content and evidence regardless of order", () => {
  const row = findings[0];
  assert.ok(repeatedSignal({ ...row, claimIds: [...row.claimIds].reverse() }, findings));
  assert.ok(!repeatedSignal({ ...row, reason: "updated" }, findings));
  assert.ok(!repeatedSignal({ ...row, evidenceIds: [] }, findings));
});
test("issuer question needs the original split and a separate later dated allocation; never assumes a carry-forward", () => {
  const context = followUpRows(workspace, findings)[0].financing;
  for (const locale of ["en","vi","zh"] as const) {
    assert.match(financingQuestion(context, locale)!, /2023-03-31.*51%.*49%.*2025-03-31.*[?？]/);
  }
  for (const ref of ["EV011", "EV012", "EV001"]) {
    const changed = structuredClone(workspace);
    changed.evidence.find(e => e.id === ref)!.quote = "No applicable evidence";
    assert.equal(followUpRows(changed, findings)[0].financing, undefined);
  }
});
