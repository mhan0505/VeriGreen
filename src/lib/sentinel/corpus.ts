import type { Company, SourceDoc } from "./types";

/** Synthetic excerpts. Structure matches HKEX announcements; figures are invented. */
export const COMPANIES: Company[] = [
  {
    id: "php",
    name: "Peak Harbour Properties",
    ticker: "0168.DEMO",
    sector: "Property development",
  },
  {
    id: "lbh",
    name: "Lantern Bay Holdings",
    ticker: "0831.DEMO",
    sector: "Property development",
  },
  {
    id: "swl",
    name: "Stone Wharf Land",
    ticker: "2688.DEMO",
    sector: "Property development",
  },
];

export const CORPUS: SourceDoc[] = [
  {
    id: "d1",
    companyId: "php",
    title: "Interim results for the six months ended 30 June 2026",
    source: "HKEX_FILING",
    publisher: "HKEXnews",
    publishedAt: "2026-08-18",
    body: "Peak Harbour Properties announces interim results. Net profit fell 22% for the period H1 2026. Revenue fell 9% for the period H1 2026. Borrowings increased to HK$48.2 billion as at 30 June 2026, metric borrowings_hkd_bn=48.2 period=2026-06-30. The board attributes the decline to slower residential sales.",
  },
  {
    id: "d2",
    companyId: "php",
    title: "Press recap: Peak Harbour interim profit lower",
    source: "NEWS",
    publisher: "Harbour Wire",
    publishedAt: "2026-08-18",
    reprintsOf: "d1",
    body: "Harbour Wire recaps the company release. Peak Harbour Properties said net profit fell 22% for the period H1 2026. No additional figures were independently obtained.",
  },
  {
    id: "d3",
    companyId: "php",
    title: "Lender note: liquidity watch on Peak Harbour",
    source: "NEWS",
    publisher: "Bay Street Desk",
    publishedAt: "2026-09-02",
    body: "An independent desk note says Peak Harbour faces tighter refinancing windows after the interim print. The note does not restate a new borrowings figure and is not a company filing.",
  },
  {
    id: "d4",
    companyId: "lbh",
    title: "Resignation of chief executive officer",
    source: "HKEX_FILING",
    publisher: "HKEXnews",
    publishedAt: "2026-09-12",
    body: "Lantern Bay Holdings announces that Ms Ada Cheung resigned as chief executive with effect from 12 September 2026. The board has appointed an interim chief executive. No disagreement with the board was disclosed.",
  },
  {
    id: "d5",
    companyId: "swl",
    title: "Inside information — regulatory investigation",
    source: "HKEX_FILING",
    publisher: "HKEXnews",
    publishedAt: "2026-10-03",
    body: "Stone Wharf Land has been notified of a regulatory investigation by the local planning authority into historical land-premium calculations. The company is cooperating. No fine amount has been determined.",
  },
  {
    id: "d6",
    companyId: "php",
    title: "Clarification announcement — borrowings",
    source: "HKEX_FILING",
    publisher: "HKEXnews",
    publishedAt: "2026-10-20",
    body: "Peak Harbour Properties clarifies the interim borrowings disclosure. Borrowings increased to HK$46.1 billion as at 30 June 2026 after excluding a joint-venture drawdown, metric borrowings_hkd_bn=46.1 period=2026-06-30. The 18 August figure is superseded.",
  },
  {
    id: "d7",
    companyId: "lbh",
    title: "Quarterly business update",
    source: "COMPANY_IR",
    publisher: "Lantern Bay IR",
    publishedAt: "2026-11-04",
    body: "Lantern Bay Holdings business update. Contracted sales were in line with the internal plan. No material adverse change to liquidity was disclosed in this update.",
  },
  {
    id: "d8",
    companyId: "swl",
    title: "Unaudited operational flash",
    source: "COMPANY_IR",
    publisher: "Stone Wharf IR",
    publishedAt: "2026-11-18",
    body: "Stone Wharf Land operational flash. Net profit fell 14% for the period 9M 2026 versus the prior year, driven by fewer completions. The regulatory investigation disclosed on 3 October remains ongoing.",
  },
];
