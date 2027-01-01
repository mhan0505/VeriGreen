import test from "node:test";
import assert from "node:assert/strict";
import { extractT2Page } from "./t2-extract.ts";
import { T2_PAGE_TEXT_202425, T2_PAGE_TEXT_202526 } from "../../components/product/t2-page-text.ts";

test("real page-10 texts extract completion year, status and 2023 Green Bond allocation", () => {
  const before = extractT2Page(T2_PAGE_TEXT_202425);
  const after = extractT2Page(T2_PAGE_TEXT_202526);
  assert.ok(before.ok && after.ok);
  assert.equal(before.value.completionYear, 2025);
  assert.match(before.value.status, /^In progress – Foundation works were completed/);
  assert.match(before.value.status, /tandem with the fit-out/);
  assert.equal(before.value.allocationAsOf, "2025-03-31");
  assert.equal(before.value.bond2023HKDm, 6177);
  assert.equal(before.value.bond2022HKDm, 5498);
  assert.equal(after.value.completionYear, 2027);
  assert.equal(after.value.status, "In progress");
  assert.equal(after.value.allocationAsOf, "2025-03-31");
  assert.equal(after.value.bond2023HKDm, 6177);
  assert.notEqual(before.value.digest, after.value.digest);
  assert.deepEqual(extractT2Page(T2_PAGE_TEXT_202526), after);
});

test("whitespace, non-breaking spaces and line wrapping do not change extraction", () => {
  const base = extractT2Page(T2_PAGE_TEXT_202526);
  assert.ok(base.ok);
  const noisy = T2_PAGE_TEXT_202526
    .replace(/ /g, "\u00a0")
    .replace(/\n/g, "\r\n")
    .replace("6,177", "6,177 ");
  const other = extractT2Page(noisy);
  assert.ok(other.ok);
  assert.equal(other.value.bond2023HKDm, 6177);
  assert.equal(other.value.completionYear, 2027);
  assert.equal(other.value.digest, base.value.digest);
});

test("a different project or a missing field fails explicitly instead of guessing", () => {
  assert.deepEqual(extractT2Page("Project name\nAsiaWorld-Expo Phase 2\nCompletion date\n2028"), {
    ok: false, reason: "not_t2_project",
  });
  const text = T2_PAGE_TEXT_202526;
  assert.deepEqual(extractT2Page(text.replace("Completion date\n2027", "Other label\n2027")), {
    ok: false, reason: "missing_completion",
  });
  assert.deepEqual(extractT2Page(text.replace(/Project status\nIn progress\n/, "")), {
    ok: false, reason: "missing_status",
  });
  assert.deepEqual(extractT2Page(text.replace("(as of 31 March 2025)", "(date pending)")), {
    ok: false, reason: "missing_allocation",
  });
  assert.deepEqual(extractT2Page(text.replace(/2023 Green Bond: HK\$[^\n]+/, "")), {
    ok: false, reason: "missing_bond",
  });
  // The 2022 Green Bond amount is optional but is not guessed from another year.
  const no2022 = extractT2Page(text.replace(/2022 Green Bond: HK\$[^\n]+/, ""));
  assert.ok(no2022.ok);
  assert.equal(no2022.value.bond2022HKDm, null);
  assert.equal(no2022.value.bond2023HKDm, 6177);
});

test("an impossible allocation day is rejected", () => {
  const broken = T2_PAGE_TEXT_202526.replace("31 March 2025", "31 Febuary 2025");
  assert.deepEqual(extractT2Page(broken), { ok: false, reason: "missing_allocation" });
});
