import test from "node:test";
import assert from "node:assert/strict";
import type { Claim, Workspace } from "./contracts.ts";
import { emptyWorkspace } from "./workspace.ts";
import {
  decimalChange,
  formatDecimalLocalized,
  parseDecimalValue,
  reconcileClaim,
  workspaceReconciliation,
} from "./reconcile.ts";

/** Synthetic reconciliation cases, not financial evidence. */
function claim(overrides: Partial<Claim> = {}): Claim {
  return {
    id: "claim-1",
    issuerId: "issuer",
    bondId: null,
    documentId: "doc",
    evidenceIds: ["ev"],
    text: "The issuer allocated US$500 million to the project.",
    scope: "PROJECT",
    scopeDescription: "Synthetic project",
    basis: "REPORTED_ACTUAL",
    eventType: "PROCEEDS_ALLOCATION",
    eventDate: null,
    reportingPeriod: "2024",
    metricName: "Allocated proceeds",
    valueRaw: "500",
    unit: "USD million",
    createdAt: "2026-12-22T00:00:00.000Z",
    extractionMethod: "MANUAL",
    ...overrides,
  };
}

const quote = "In 2024 the issuer allocated US$500 million to the project.";
const page = `Preamble text.\n${quote}\nOther rows: US$250 million.`;

test("a value, unit and period present in the cited quote raise no issues", () => {
  assert.deepEqual(reconcileClaim(claim(), [quote], [page]), []);
});

test("a value that is not in the quote is reported but the claim is never changed", () => {
  const input = claim({ valueRaw: "250" });
  const snapshot = JSON.stringify(input);
  const issues = reconcileClaim(input, [quote], [page]);
  assert.equal(issues[0].code, "VALUE_NOT_IN_QUOTE");
  assert.equal(issues[0].severity, "REVIEW");
  assert.equal(JSON.stringify(input), snapshot);
  assert.equal(input.valueRaw, "250");
});

test("a value absent from the whole page and a missing unit are flagged", () => {
  const issues = reconcileClaim(claim({ valueRaw: "999", unit: "" }), [quote], [page]);
  const codes = issues.map((issue) => issue.code);
  assert.ok(codes.includes("VALUE_NOT_ON_PAGE"));
  assert.ok(codes.includes("UNIT_MISSING"));
});

test("currency conflicts are flagged without any conversion", () => {
  const issues = reconcileClaim(claim({ unit: "EUR million" }), [quote], [page]);
  const conflict = issues.find((issue) => issue.code === "CURRENCY_CONFLICT");
  assert.ok(conflict);
  assert.match(conflict!.message, /Do not convert/);
  assert.equal(claim({ unit: "EUR million" }).unit, "EUR million");
});

test("unit words and reporting period must be supported by the cited source", () => {
  const unitIssues = reconcileClaim(claim({ unit: "USD barrels" }), [quote], [page]);
  assert.ok(unitIssues.some((issue) => issue.code === "UNIT_NOT_FOUND" && /barrels/.test(issue.message)));

  const periodIssues = reconcileClaim(claim({ reportingPeriod: "2021" }), [quote], [page]);
  assert.ok(periodIssues.some((issue) => issue.code === "PERIOD_NOT_FOUND"));

  const missingPeriod = reconcileClaim(claim({ reportingPeriod: "" }), [quote], [page]);
  assert.ok(missingPeriod.some((issue) => issue.code === "PERIOD_MISSING"));
});

test("portfolio or project figures linked to a bond are not treated as bond allocations", () => {
  const issues = reconcileClaim(claim({ bondId: "bond-1", scope: "PORTFOLIO" }), [quote], [page]);
  assert.equal(issues[0].code, "SCOPE_NOT_BOND");
  assert.equal(issues[0].severity, "INFO");
});

test("qualitative claims without digits do not produce numeric reconciliation noise", () => {
  const issues = reconcileClaim(
    claim({ valueRaw: "", unit: "", reportingPeriod: "" }),
    [quote],
    [page],
  );
  assert.deepEqual(issues, []);
});

test("a value that is only a substring of a larger number does not count as present", () => {
  // "100" must not be satisfied by the digits inside "29,100": it is absent
  // from both the quote and the page, so it is reported as not on the page
  // (not silently accepted as a match).
  const q = "In 2023 the issuer allocated US$29,100 million to the project.";
  const issues = reconcileClaim(claim({ valueRaw: "100", reportingPeriod: "2023" }), [q], [q]);
  assert.ok(issues.some((issue) => issue.code === "VALUE_NOT_ON_PAGE"));
  assert.ok(!issues.some((issue) => issue.code === "VALUE_NOT_IN_QUOTE"));
});

test("comma formatting does not decide presence", () => {
  const q = "In 2024 the issuer allocated US$7,850 million to the project.";
  assert.deepEqual(reconcileClaim(claim({ valueRaw: "7850" }), [q], [q]), []);
  assert.deepEqual(reconcileClaim(claim({ valueRaw: "7,850" }), [q], [q]), []);
});

test("a rounded or partial decimal is not accepted as the quoted value", () => {
  const issues = reconcileClaim(claim({ valueRaw: "500.5" }), [quote], [page]);
  assert.ok(issues.some((issue) => issue.code === "VALUE_NOT_ON_PAGE"));
});

test("glued currency unit HKD29.1 counts as the unit", () => {
  const q = "In 2024 the project allocated HKD29.1 billion to the works.";
  const issues = reconcileClaim(
    claim({ valueRaw: "29.1", unit: "HKD billion", reportingPeriod: "2024" }),
    [q],
    [q],
  );
  assert.deepEqual(issues, []);
});

test("a claim in billions matches the same figure written out in full", () => {
  const q = "In 2024 the project spent HK$29,100,000,000 on the works.";
  const issues = reconcileClaim(
    claim({ valueRaw: "29.1", unit: "HKD billion", reportingPeriod: "2024" }),
    [q],
    [q],
  );
  assert.ok(!issues.some((issue) => issue.code === "VALUE_NOT_ON_PAGE"));
  assert.ok(!issues.some((issue) => issue.code === "VALUE_NOT_IN_QUOTE"));
});

test("workspaceReconciliation maps issues per claim using its own evidence and page", () => {
  const workspace: Workspace = emptyWorkspace();
  workspace.issuers.push({ id: "issuer", legalName: "Synthetic issuer" });
  workspace.documents.push({
    id: "doc",
    issuerId: "issuer",
    title: "Allocation report",
    type: "ALLOCATION_REPORT",
    publisher: "Synthetic issuer",
    sourceUrl: "",
    filename: "doc.pdf",
    sha256: "a".repeat(64),
    publicationDate: null,
    publicationPrecision: "UNKNOWN",
    reportingPeriod: "2024",
    importedAt: "2026-12-22T00:00:00.000Z",
    origin: "UPLOAD",
    pages: [{ number: 3, text: page }],
  });
  workspace.evidence.push({ id: "ev", documentId: "doc", page: 3, quote });
  workspace.claims.push(claim());
  workspace.claims.push(claim({ id: "claim-2", valueRaw: "777", unit: "USD million" }));
  const map = workspaceReconciliation(workspace);
  assert.deepEqual(map.get("claim-1"), []);
  assert.ok(map.get("claim-2")?.some((issue) => issue.code === "VALUE_NOT_ON_PAGE"));
});

test("decimal display arithmetic is exact and rejects non-numeric text", () => {
  assert.equal(parseDecimalValue("881,474.236")?.units, 881474236n);
  assert.equal(parseDecimalValue("881,474.236")?.scale, 3);
  assert.equal(parseDecimalValue("29.1")?.units, 291n);
  assert.equal(parseDecimalValue("fully allocated"), null);
  assert.equal(parseDecimalValue("12,34"), null);
  // The engine's G9 example: 903,722,000 -> 881,474,236 kgCO2e.
  assert.deepEqual(decimalChange("903,722,000", "881,474,236"), {
    delta: "-22247764",
    percent: "-2.46",
  });
  // No binary floating-point residue for a value like 0.1 + 0.2.
  assert.deepEqual(decimalChange("0.1", "0.3"), { delta: "0.2", percent: "200" });
  assert.deepEqual(decimalChange("1.25", "1.25"), { delta: "0", percent: "0" });
  assert.equal(decimalChange("1.25", "1.25")?.percent, "0");
  assert.deepEqual(decimalChange("0", "5"), { delta: "5", percent: null });
  assert.equal(decimalChange("not numeric", "5"), null);
});

test("localized decimal formatting keeps every digit and the locale grouping", () => {
  assert.equal(formatDecimalLocalized("903722000", "en", { signed: true }), "903,722,000");
  assert.equal(formatDecimalLocalized("-22247764", "en"), "-22,247,764");
  assert.equal(formatDecimalLocalized("+126", "en", { signed: true }), "+126");
  assert.equal(formatDecimalLocalized("881474.236", "vi"), "881.474,236");
  assert.equal(formatDecimalLocalized("123456789012345678901234567890", "en"), "123,456,789,012,345,678,901,234,567,890");
});
