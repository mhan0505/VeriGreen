import type { Locale } from "./messages.ts";

// Selected T2 Concourse cells from the English SFT reports, p. 10. Availability
// is based on the Sustainability Report package, not the standalone PDF upload.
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

type T2Record = Readonly<{
  edition: string;
  page: string;
  packageRelease: string;
  completionYear: number;
  status: string;
  allocationAsOf: string;
  bond2023HKDm: number;
}>;

export const t2Records: readonly [T2Record, T2Record] = [
  {
    edition: "2024/25",
    page: `${report}202425_ENG.pdf#page=10`,
    packageRelease: "2025-08-29",
    completionYear: 2025,
    status: "In progress – Foundation works were completed. The superstructure works continued in tandem with the fit-out and building services works",
    allocationAsOf: "2025-03-31",
    bond2023HKDm: 6177,
  },
  {
    edition: "2025/26",
    page: `${report}202526_ENG.pdf#page=10`,
    packageRelease: "2026-08-28",
    completionYear: 2027,
    status: "In progress",
    allocationAsOf: "2025-03-31",
    bond2023HKDm: 6177,
  },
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
