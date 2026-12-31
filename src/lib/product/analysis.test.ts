import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateAnalysisResult, findingState, findingScope, findingTriageRank, sortFindingsForTriage } from "./analysis.ts";
import type { AnalysisFinding } from "./contracts.ts";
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

test("finding review resolves only the selected alert and retains the engine result", () => {
  const input = structuredClone(workspace);
  const finding = validateAnalysisResult(valid, input).findings[0];
  finding.status = "CONTRADICTED";
  finding.alertDecision = "YES";
  input.reviews.push({ id: "review-1", claimId: finding.claimIds[0], findingId: finding.id,
    findingReason: finding.reason, decision: "SUPPORTED", reason: "Rounded values agree", reviewedAt: "2026-12-31T12:00:00.000Z" });
  assert.equal(findingState(input, finding).status, "SUPPORTED");
  assert.equal(findingState(input, finding).alertDecision, "NO");
  assert.equal(findingState(input, { ...finding, id: "another-finding" }).alertDecision, "YES");
  assert.equal(finding.status, "CONTRADICTED");
  assert.equal(findingState(input, { ...finding, reason: "A new conflict" }).alertDecision, "YES");
  input.reviews.push({ ...input.reviews.at(-1)!, id: "review-2", decision: "UNVERIFIED" });
  assert.equal(findingState(input, finding).alertDecision, "NEEDS_REVIEW");
  assert.equal(validateWorkspace(input).reviews.at(-1)?.findingId, finding.id);
});

test("finding wording uses portfolio or issuer scope without changing bond-scoped claims", () => {
  const claim = { ...workspace.claims[0], bondId: "B001", scope: "PORTFOLIO" as const };
  assert.equal(findingScope("Metric (bond B001)", [claim], "en"), "Metric (Portfolio scope)");
  assert.equal(findingScope("Metric (bond B001)", [{ ...claim, scope: "ISSUER" }], "vi"), "Metric (Phạm vi tổ chức phát hành)");
  assert.equal(findingScope("指標（債券 B001）", [claim], "zh"), "指標（投資組合範圍）");
  assert.equal(findingScope("Metric (bond B001)", [{ ...claim, scope: "BOND" }], "en"), "Metric (bond B001)");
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

test("optional engine provenance is kept when well-formed and dropped when malformed", () => {
  const withEngine = validateAnalysisResult(
    {
      ...valid,
      engine: {
        name: "verigreen-graph",
        version: "1.1.0",
        graphSchema: "sentinel-graph-v1",
        domainRules: ["R1", "R2", "R3", "R4"],
        genericRules: ["G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8"],
        genericApplied: true,
        graphNodes: 42,
        graphEdges: 40,
      },
    },
    workspace,
  );
  assert.equal(withEngine.engine?.version, "1.1.0");
  assert.equal(withEngine.engine?.genericApplied, true);
  assert.equal(withEngine.engine?.graphNodes, 42);
  const malformed = validateAnalysisResult({ ...valid, engine: { name: "x" } }, workspace);
  assert.equal(malformed.engine, undefined);
  assert.equal(validateAnalysisResult(valid, workspace).engine, undefined);
});

test("generic rule findings validate like domain findings", () => {
  const generic = validateAnalysisResult(
    {
      ...valid,
      requestId: "run-live-1",
      findings: [{ ...valid.findings[0], id: "F-G6-B001" }],
    },
    workspace,
  );
  assert.equal(generic.findings[0].id, "F-G6-B001");
  assert.equal(generic.requestId, "run-live-1");
});

test("findings are triaged CONTRADICTED/YES first, then NEEDS_REVIEW/UNVERIFIED, then the rest, keeping engine order on ties", () => {
  const make = (id: string, status: AnalysisFinding["status"], alertDecision: AnalysisFinding["alertDecision"]): AnalysisFinding => ({
    ...valid.findings[0],
    id,
    status,
    alertDecision,
  });
  const input = [
    make("F-SUP-1", "SUPPORTED", "NO"),
    make("F-UNV-1", "UNVERIFIED", "NEEDS_REVIEW"),
    make("F-CON-1", "CONTRADICTED", "YES"),
    make("F-SUP-2", "SUPPORTED", "NO"),
    make("F-UNV-2", "UNVERIFIED", "NEEDS_REVIEW"),
    make("F-CON-2", "CONTRADICTED", "YES"),
  ];
  assert.deepEqual(
    sortFindingsForTriage(input).map((finding) => finding.id),
    ["F-CON-1", "F-CON-2", "F-UNV-1", "F-UNV-2", "F-SUP-1", "F-SUP-2"],
  );
  assert.equal(findingTriageRank(input[0]), 2);
  assert.equal(findingTriageRank(input[1]), 1);
  assert.equal(findingTriageRank(input[2]), 0);
  // A CONTRADICTED finding with a non-YES alert still sorts first.
  assert.equal(findingTriageRank(make("F-CON-3", "CONTRADICTED", "NO")), 0);
});
