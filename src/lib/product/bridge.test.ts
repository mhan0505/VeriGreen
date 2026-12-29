import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateAnalysisResult } from "./analysis.ts";
import {
  createAnalysisRequest,
  validateWorkspace,
} from "./workspace.ts";

/**
 * DEV evidence-pack regression. These are real AAHK source records, not gold
 * labels: claims stay unreviewed (reviews: []) and L004 stays NEEDS_REVIEW.
 * The pack is pinned under FinGraph_GreenBond_Data/05_Product_Bridge and
 * rebuilt by build_bridge.py; this test only guards the product contract.
 */
const packUrl = new URL(
  "../../../../FinGraph_GreenBond_Data/05_Product_Bridge/workspace_dev.json",
  import.meta.url,
);

function loadPack() {
  return validateWorkspace(JSON.parse(readFileSync(packUrl, "utf8")));
}

test("DEV bridge pack validates against the product workspace contract", () => {
  const pack = loadPack();
  assert.equal(pack.documents.length, 5);
  assert.equal(pack.claims.length, 16);
  assert.equal(pack.evidence.length, 16);
  assert.equal(pack.documentBondLinks.length, 4);
  assert.deepEqual(pack.reviews, []);
  assert.ok(
    pack.documents.every(
      (doc) => doc.origin === "PINNED_PILOT" && doc.publicationPrecision === "DAY",
    ),
  );
  assert.equal(pack.bonds[0].identityStatus, "CONFIRMED");
});

test("DEV bridge replay filters by verified report-package publication dates", () => {
  const pack = loadPack();
  const at2025 = createAnalysisRequest(pack, "2025-12-31");
  assert.equal(at2025.mode, "HISTORICAL_REPLAY");
  assert.deepEqual(
    at2025.workspace.documents.map((doc) => doc.id),
    ["D001", "D002", "D003", "D004", "D005"],
  );
  assert.equal(at2025.workspace.claims.length, 16);
  assert.deepEqual(at2025.workspace.reviews, []);

  const at2024 = createAnalysisRequest(pack, "2024-09-01");
  assert.deepEqual(
    at2024.workspace.documents.map((doc) => doc.id),
    ["D001", "D002", "D004", "D005"],
  );
  // D003's 2024/25 claims (C001, C002, C006, C009, C010, C014, C016) are excluded.
  assert.equal(at2024.workspace.claims.length, 9);

  const at2023 = createAnalysisRequest(pack, "2023-01-15");
  assert.deepEqual(
    at2023.workspace.documents.map((doc) => doc.id),
    ["D001", "D002"],
  );
  assert.equal(at2023.workspace.claims.length, 2);
});

test("DEV bridge keeps framework applicability and certification uncertainty unresolved", () => {
  const pack = loadPack();
  const frameworkLink = pack.documentBondLinks.find((link) => link.id === "L004");
  assert.equal(frameworkLink?.status, "NEEDS_REVIEW");
  const certification = pack.claims.find((claim) => claim.id === "C016");
  assert.equal(certification?.extractionUncertainty?.kind, "SOURCE_INCOMPLETE");
  const t2c = pack.claims.find((claim) => claim.id === "C006");
  assert.equal(t2c?.scope, "PROJECT");
  assert.equal(t2c?.basis, "REPORTED_ACTUAL");
});

function loadPilotJson(name: string): unknown {
  return JSON.parse(
    readFileSync(new URL(`../../../../baseproduct/public/pilot/${name}`, import.meta.url), "utf8"),
  );
}

test("the pinned public DEV workspace matches the bridge pack", () => {
  assert.deepEqual(validateWorkspace(loadPilotJson("workspace.dev.json")), loadPack());
});

test("pinned analysis fixtures validate against every DEV replay workspace", () => {
  const pack = loadPack();
  const cases = [
    { asOf: "2025-12-31", file: "analysis_result_dev.json", findings: 4 },
    { asOf: "2024-09-01", file: "analysis_result_dev_2024-09-01.json", findings: 1 },
    { asOf: "2023-01-15", file: "analysis_result_dev_2023-01-15.json", findings: 0 },
  ] as const;
  for (const item of cases) {
    const request = createAnalysisRequest(pack, item.asOf);
    const fixture = loadPilotJson(item.file) as { requestId?: string };
    // The UI sends this request ID to the file provider for pinned replays.
    assert.equal(fixture.requestId, `run-dev-replay-${item.asOf}`);
    const result = validateAnalysisResult(fixture, request.workspace);
    assert.equal(result.findings.length, item.findings);
  }
});

test("pinned DEV findings keep R4 unverified and assert no alert", () => {
  const request = createAnalysisRequest(loadPack(), "2025-12-31");
  const result = validateAnalysisResult(
    loadPilotJson("analysis_result_dev.json"),
    request.workspace,
  );
  assert.deepEqual(
    result.findings.map((finding) => finding.id),
    ["F-R1-B001", "F-R2-B001", "F-R3-B001", "F-R4-B001"],
  );
  assert.deepEqual(
    result.findings.map((finding) => finding.status),
    ["SUPPORTED", "SUPPORTED", "SUPPORTED", "UNVERIFIED"],
  );
  assert.deepEqual(
    result.findings.map((finding) => finding.alertDecision),
    ["NO", "NO", "NO", "NEEDS_REVIEW"],
  );
  const r4 = result.findings[3];
  assert.deepEqual([...r4.claimIds].sort(), ["C001", "C002", "C011", "C012"]);
});
