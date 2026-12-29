import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateAnalysisResult } from "./analysis.ts";
import { validateWorkspace } from "./workspace.ts";

const packUrl = new URL("../../../../FinGraph_GreenBond_Data/05_Product_Bridge/workspace_dev.json", import.meta.url);
const workspace = validateWorkspace(JSON.parse(readFileSync(packUrl, "utf8")));
const valid = {
  contractVersion: "sentinel-analysis-v1",
  requestId: "run-dev-replay-2025-12-31",
  findings: [{
    id: "F-R1-B001",
    claimIds: ["C001"],
    evidenceIds: ["EV001"],
    status: "SUPPORTED",
    alertDecision: "NO",
    reason: "The reports describe a change in allocation status.",
    nextAction: "Review the cited reports.",
  }],
};

test("valid findings are accepted with their request ID", () => {
  assert.equal(validateAnalysisResult(valid, workspace).findings[0].id, "F-R1-B001");
  assert.equal(validateAnalysisResult(valid, workspace).requestId, valid.requestId);
});

test("empty findings are valid", () => {
  assert.deepEqual(validateAnalysisResult({ ...valid, findings: [] }, workspace).findings, []);
});

test("unknown claim references name the finding and claim", () => {
  const invalid = structuredClone(valid);
  invalid.findings[0].claimIds = ["C-UNKNOWN"];
  assert.throws(() => validateAnalysisResult(invalid, workspace), /Finding F-R1-B001.*claim không tồn tại: C-UNKNOWN/);
});

test("unknown evidence references are rejected", () => {
  const invalid = structuredClone(valid);
  invalid.findings[0].evidenceIds = ["EV-UNKNOWN"];
  assert.throws(() => validateAnalysisResult(invalid, workspace), /Finding F-R1-B001.*evidence không tồn tại: EV-UNKNOWN/);
});

test("evidence must support at least one claim named by the finding", () => {
  const unrelated = structuredClone(valid);
  unrelated.findings[0].evidenceIds = ["EV002"];
  assert.throws(() => validateAnalysisResult(unrelated, workspace), /unrelated to its claims: EV002/);
});

test("duplicate finding IDs are rejected", () => {
  const duplicated = structuredClone(valid);
  duplicated.findings.push({ ...valid.findings[0] });
  assert.throws(() => validateAnalysisResult(duplicated, workspace), /trùng ID/);
});

test("duplicate claim and evidence IDs inside one finding are rejected", () => {
  const duplicatedClaims = structuredClone(valid);
  duplicatedClaims.findings[0].claimIds = ["C001", "C001"];
  assert.throws(() => validateAnalysisResult(duplicatedClaims, workspace), /claimIds bị trùng/);

  const duplicatedEvidence = structuredClone(valid);
  duplicatedEvidence.findings[0].evidenceIds = ["EV001", "EV001"];
  assert.throws(() => validateAnalysisResult(duplicatedEvidence, workspace), /evidenceIds bị trùng/);
});

test("unsupported statuses and missing claim references are rejected", () => {
  assert.throws(() => validateAnalysisResult({ ...valid, findings: [{ ...valid.findings[0], status: "MAYBE" }] }, workspace), /status không hợp lệ/);
  assert.throws(() => validateAnalysisResult({ ...valid, findings: [{ ...valid.findings[0], claimIds: [] }] }, workspace), /ít nhất một claim/);
});
