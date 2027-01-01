import test from "node:test";
import assert from "node:assert/strict";
import { compareT2, t2AsOf, t2Cutoffs, t2Records, t2Sources } from "./t2-update-case.ts";

test("package releases gate the T2 records, independently of the allocation date", () => {
  assert.equal(t2Sources.releaseBasis, "REPORT_PACKAGE_RELEASE");
  assert.deepEqual(t2Cutoffs, ["2026-08-27", "2026-08-28"]);
  for (const day of ["2023-01-15", "2024-09-01", "2025-03-31", "2025-08-28"]) {
    assert.deepEqual(t2AsOf(day, "en"), { records: [], comparison: null, draft: null });
  }
  for (const day of ["2025-08-29", "2025-12-31", "2026-08-27"]) {
    const before = t2AsOf(day, "en");
    assert.deepEqual(before, { records: [t2Records[0]], comparison: null, draft: null });
    assert.doesNotMatch(JSON.stringify(before), /2027|202526|2025\/26/);
  }
  assert.deepEqual(t2AsOf("2026-08-28", "en").records, t2Records);
  assert.deepEqual(t2AsOf("2026-08-29", "en"), t2AsOf("2026-08-28", "en"));
});

test("completion years differ; both 2023 Green Bond values are for the same day", () => {
  assert.deepEqual(t2AsOf("2026-08-28", "en").comparison, {
    from: 2025, to: 2027, yearChange: 2, sameAllocationDate: true, sameAmount: true,
  });
  for (const record of t2Records) {
    assert.equal(record.bond2023HKDm, 6177);
    assert.equal(record.allocationAsOf, "2025-03-31");
    assert.match(record.status, /^In progress/);
  }
  assert.match(t2Records[0].status, /Foundation works were completed/);
  assert.equal(t2Records[1].status, "In progress");
});

test("comparison derives each result from the two supplied records", () => {
  const [a, b] = t2Records;
  assert.equal(compareT2(a, a).yearChange, 0);
  assert.equal(compareT2(b, a).yearChange, -2);
  assert.equal(compareT2(a, { ...b, allocationAsOf: "2026-03-31" }).sameAllocationDate, false);
  assert.equal(compareT2(a, { ...b, bond2023HKDm: 6200 }).sameAmount, false);
});

test("each localized question includes both report pages only after release", () => {
  const wording = { en: /actual energy savings/, vi: /tiết kiệm năng lượng thực tế/, zh: /實際節能量/ };
  for (const locale of ["en", "vi", "zh"] as const) {
    assert.equal(t2AsOf(t2Cutoffs[0], locale).draft, null);
    const { draft } = t2AsOf(t2Cutoffs[1], locale);
    assert.ok(draft);
    assert.match(draft.question, /2025.*2027/);
    assert.match(draft.question, wording[locale]);
    assert.ok(draft.text.startsWith(draft.question));
    assert.deepEqual(draft.text.match(/https:\/\/\S+/g), t2Records.map(r => r.page));
  }
});

test("citations point to the two T2 tables, release, appendix and financing caveat", () => {
  const airport = "https://www.hongkongairport.com";
  const root = `${airport}/iwov-resources/file/sustainability`;
  const sft = `${root}/environment/sustainable-finance/AAHK_Sustainable_Finance_Transactions_Annual_Report_`;
  assert.deepEqual(t2Records.map(r => r.page), [`${sft}202425_ENG.pdf#page=10`, `${sft}202526_ENG.pdf#page=10`]);
  assert.equal(t2Sources.announcement, `${airport}/en/media-centre/press-release/2026/pr_1885`);
  assert.equal(t2Sources.appendix, `${root}/sustainability-report/AA_Sustainability_Report_202526_ENG.pdf#page=171`);
  assert.equal(t2Sources.financing, `${sft}202526_ENG.pdf#page=8`);
  assert.equal(t2Sources.financingExcerpt, "For details on new funding versus refinancing for Eligible Projects, see previous SFTs Annual Reports.");
});
