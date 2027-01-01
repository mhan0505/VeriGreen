import type { Locale } from "./messages.ts";
import { extractT2Page } from "../../lib/product/t2-extract.ts";
import { T2_PAGE_TEXT_202425, T2_PAGE_TEXT_202526 } from "./t2-page-text.ts";

// Selected T2 Concourse cells from the English SFT reports, p. 10. The values
// below are parsed deterministically from the included page-10 text; the
// reports are not fetched or watched live. Availability is based on the
// Sustainability Report package release, not the standalone PDF upload.
const airport = "https://www.hongkongairport.com";
const sustainability = `${airport}/iwov-resources/file/sustainability`;
const report = `${sustainability}/environment/sustainable-finance/AAHK_Sustainable_Finance_Transactions_Annual_Report_`;

export const t2Sources = {
  releaseBasis: "REPORT_PACKAGE_RELEASE",
  announcement: `${airport}/en/media-centre/press-release/2026/pr_1885`,
  appendix: `${sustainability}/sustainability-report/AA_Sustainability_Report_202526_ENG.pdf#page=171`,
  financing: `${report}202526_ENG.pdf#page=8`,
  financingExcerpt: "For details on new funding versus refinancing for Eligible Projects, see previous SFTs Annual Reports.",
} as const;

export type T2Record = Readonly<{
  edition: string;
  page: string;
  packageRelease: string;
  completionYear: number;
  status: string;
  allocationAsOf: string;
  bond2023HKDm: number;
  bond2022HKDm: number | null;
  provenance: Readonly<{ method: "deterministic-page-text"; page: number; digest: string }>;
}>;

function record(
  edition: string,
  source: string,
  packageRelease: string,
  pageText: string,
): T2Record {
  const result = extractT2Page(pageText);
  if (!result.ok)
    throw new Error(`T2 page-10 extraction failed for ${edition}: ${result.reason}`);
  const fields = result.value;
  return {
    edition,
    page: `${report}${source}#page=10`,
    packageRelease,
    completionYear: fields.completionYear,
    status: fields.status,
    allocationAsOf: fields.allocationAsOf,
    bond2023HKDm: fields.bond2023HKDm,
    bond2022HKDm: fields.bond2022HKDm,
    provenance: { method: "deterministic-page-text", page: 10, digest: fields.digest },
  };
}

export const t2Records: readonly [T2Record, T2Record] = [
  record("2024/25", "202425_ENG.pdf", "2025-08-29", T2_PAGE_TEXT_202425),
  record("2025/26", "202526_ENG.pdf", "2026-08-28", T2_PAGE_TEXT_202526),
];

export function compareT2(previous: T2Record, current: T2Record) {
  return {
    from: previous.completionYear,
    to: current.completionYear,
    yearChange: current.completionYear - previous.completionYear,
    sameAllocationDate: previous.allocationAsOf === current.allocationAsOf,
    sameAmount: previous.bond2023HKDm === current.bond2023HKDm,
  };
}

// Inclusive Hong Kong calendar days. Filter before deriving any text or links.
export const t2Cutoffs = ["2026-08-27", t2Records[1].packageRelease] as const;

export function t2AsOf(day: string, locale: Locale) {
  const records = t2Records.filter((record) => record.packageRelease <= day);
  const comparison = records.length === 2 ? compareT2(records[0], records[1]) : null;
  if (!comparison?.yearChange) return { records, comparison, draft: null };

  const { from, to } = comparison;
  const question = {
    en: `What led AAHK to revise the T2 Concourse completion year from ${from} to ${to}? When will you start measuring actual energy savings against the estimate, and when will you publish the first results?`,
    vi: `Vì sao AAHK điều chỉnh năm hoàn thành T2 Concourse từ ${from} sang ${to}? Khi nào quý cơ quan sẽ bắt đầu đo mức tiết kiệm năng lượng thực tế để đối chiếu với ước tính và công bố kết quả đầu tiên?`,
    zh: `機管局為何將二號客運廊的完工年份由 ${from} 年改為 ${to} 年？何時會開始量度實際節能量並與估算作比較？何時會公布首批結果？`,
  }[locale];
  const references = records.map(({ edition, page }) => `AAHK · Sustainable Finance Transactions Annual Report ${edition} · p. 10\n${page}`);
  return { records, comparison, draft: { question, text: [question, ...references].join("\n\n") } };
}
