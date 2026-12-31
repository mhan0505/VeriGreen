import type { Claim } from "../../lib/product/contracts.ts";
import { formatDecimalLocalized, parseDecimalValue } from "../../lib/product/reconcile.ts";
import type { Locale } from "./messages.ts";

// Only known display labels are translated. Quotes and the underlying claims
// retain the exact source text, including its unit and stated precision.
const metrics = new Map([
  ["Allocation status", { vi: "Tình trạng phân bổ vốn", zh: "資金分配狀況" }],
  ["Total proceeds allocated", { vi: "Tổng vốn đã phân bổ", zh: "已分配資金總額" }],
  ["Bond proceeds allocated to T2 Concourse", { vi: "Vốn trái phiếu phân bổ cho T2 Concourse", zh: "分配予 T2 Concourse 的債券資金" }],
  ["Estimated annual energy savings", { vi: "Lượng điện tiết kiệm ước tính hằng năm", zh: "估算每年節省電量" }],
  ["Estimated annual avoided emissions", { vi: "Lượng phát thải tránh được ước tính hằng năm", zh: "估算每年避免的排放量" }],
  ["Share of new financing", { vi: "Tỷ lệ tài trợ mới", zh: "新融資比例" }],
  ["Share of refinancing", { vi: "Tỷ lệ tái tài trợ", zh: "再融資比例" }],
  ["Review opinion", { vi: "Ý kiến đánh giá", zh: "評估意見" }],
  ["Assurance level", { vi: "Mức độ đảm bảo", zh: "鑒證程度" }],
  ["Allocation timing commitment", { vi: "Cam kết về thời hạn phân bổ vốn", zh: "資金分配時限承諾" }],
  ["Certification", { vi: "Chứng nhận", zh: "認證" }],
]);

const statuses = new Map([
  ["fully allocated", { vi: "đã phân bổ toàn bộ", zh: "已全數分配" }],
  ["fully allocated or earmarked", { vi: "đã phân bổ hoặc dành riêng toàn bộ", zh: "已全數分配或預留" }],
  ["limited", { vi: "có giới hạn", zh: "有限" }],
  ["Pre-issuance Stage Certificate", { vi: "Giấy chứng nhận trước khi phát hành", zh: "發行前階段證書" }],
]);

const units = new Map([
  ["HK$ million", { vi: "triệu HK$", zh: "百萬港元" }],
  ["HKD million", { vi: "triệu HKD", zh: "百萬港元" }],
  ["HKD billion", { vi: "tỷ HKD", zh: "十億港元" }],
  ["USD million", { vi: "triệu USD", zh: "百萬美元" }],
  ["MWh/year", { vi: "MWh/năm", zh: "MWh/年" }],
  ["tCO2e", { vi: "tCO₂e", zh: "tCO₂e" }],
  ["kgCO2e", { vi: "kgCO₂e", zh: "kgCO₂e" }],
  ["tCO2e/year", { vi: "tCO₂e/năm", zh: "tCO₂e/年" }],
  ["kgCO2e/year", { vi: "kgCO₂e/năm", zh: "kgCO₂e/年" }],
]);

export function localizedMetric(locale: Locale, metric: string): string {
  return locale === "en" ? metric : metrics.get(metric)?.[locale] ?? metric;
}

export function localizedValue(locale: Locale, claim: Pick<Claim, "valueRaw" | "unit">): string {
  const { valueRaw, unit } = claim;
  if (!valueRaw) return "";
  const value = parseDecimalValue(valueRaw)
    ? formatDecimalLocalized(valueRaw.normalize("NFKC").replace(/[,\s]/g, ""), locale, { signed: true })
    : locale === "en" ? valueRaw : statuses.get(valueRaw)?.[locale] ?? valueRaw;
  if (!unit || unit === "%") return value + unit;
  const label = locale === "en" ? unit : units.get(unit.normalize("NFKC"))?.[locale] ?? unit;
  return `${value} ${label}`;
}

/** Compact the UUID portion only; the full identifier remains the record key. */
export function shortId(id: string): string {
  return id.replace(/\b([a-f\d]{8})-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{8}([a-f\d]{4})(?=$|-\d+$)/i, "$1…$2");
}
