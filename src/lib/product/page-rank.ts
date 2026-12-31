import { EXTRACTION_PAGE_CHAR_LIMIT, type ExtractionPage } from "./extraction.ts";

// Count independent signals once, so repeated table headers cannot dominate.
const topics = [
  ["allocation", /\b(?:allocat(?:e[ds]?|ing|ions?)|unallocated|earmarked|refinancing|use of proceeds|eligible projects?)\b|phân bổ|sử dụng vốn|tái cấp vốn|資金用途|募集資金|資金分配|已分配|再融資|合資格項目/u],
  ["impact", /\b(?:emissions?|energy savings?|energy efficiency|renewable energy|environmental impact|avoided|carbon reduction)\b|phát thải|tiết kiệm năng lượng|năng lượng tái tạo|減排|排放|節能|節省能源|可再生能源|環境效益/u],
  ["assurance", /\b(?:verification|assurance|second.party opinion|external review|certification|restated|correction)\b|xác minh|đảm bảo độc lập|đính chính|核證|鑒證|認證|外部評審|更正/u],
  ["terms", /\b(?:green bonds?|isin|coupon rate|maturity date|principal amount)\b|trái phiếu xanh|ngày đáo hạn|綠色債券|到期日|票面利率/u],
] as const;

const quantity = /(?:hk\$|us\$|hkd|usd|vnd|港元|美元)\s*\d|\d\s*(?:%|million|billion|triệu|tỷ|億|萬|港元|美元|兆瓦時|噸|(?:[kmg]wh|tco2e?|tonnes?|tons?)\b)/u;

export function rankPages(pages: readonly ExtractionPage[]) {
  return pages.flatMap((page) => {
    // Score only the prefix that can actually be included in a page request.
    const text = page.text.slice(0, EXTRACTION_PAGE_CHAR_LIMIT).normalize("NFKC")
      .toLowerCase().replace(/\s+/g, " ");
    const matches = topics.filter(([, pattern]) => pattern.test(text)).map(([topic]) => topic);
    if (!matches.length) return [];
    const measured = quantity.test(text);
    const score = (matches.includes("allocation") ? 4 : 0) + (matches.includes("impact") ? 3 : 0)
      + (matches.includes("assurance") ? 2 : 0) + (matches.includes("terms") ? 1 : 0)
      + (measured ? 4 : 0);
    return [{ number: page.number, matches, measured, score }];
  }).sort((a, b) => b.score - a.score || a.number - b.number);
}
