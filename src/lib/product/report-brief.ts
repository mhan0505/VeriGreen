import { formatDecimalLocalized } from "./reconcile.ts";
import { reportText, type ReportLocale } from "./report-locales.ts";
import { publishedBy, reportAnalysisState, type ReportFindingInput, type ReportGraphFindingInput, type ReportRequest } from "./report.ts";

// Questions and checks are authored here. Engine reasons, review notes and
// extracted free text never become summary prose.
const checks = {
  R1: ["Allocation status: distinguish earmarked funds from amounts already allocated.", "Tình trạng phân bổ: tách vốn đã dành riêng khỏi vốn đã phân bổ.", "資金分配狀況：分清已預留和已分配的款項。"],
  R2: ["Project allocation: check that both amounts cover the same bond.", "Phân bổ cho dự án: kiểm tra hai khoản có thuộc cùng một trái phiếu hay không.", "項目資金分配：核對兩筆款項是否來自同一債券。"],
  R3: ["Impact estimates: check the assumptions against measured data.", "Tác động ước tính: đối chiếu các giả định với số liệu thực đo.", "效益估算：以實測數據核對假設。"],
  R4: ["Financing and refinancing: ask the issuer for the period-end split and its supporting table.", "Tài trợ mới và tái tài trợ: đề nghị tổ chức phát hành cung cấp tỷ lệ cuối kỳ và bảng tính kèm theo.", "新融資及再融資：向發行人索取期末比例及相關計算表。"],
  G1: ["Units: check the conversion before comparing figures.", "Đơn vị: kiểm tra cách quy đổi trước khi so sánh.", "單位：比較數字前先核對換算方法。"],
  G2: ["Reporting scope: check which projects or bonds each figure covers.", "Phạm vi: kiểm tra từng số liệu áp dụng cho dự án hoặc trái phiếu nào.", "披露範圍：核對各數字涵蓋的項目或債券。"],
  G3: ["Reporting basis: separate estimates from measured figures.", "Cơ sở số liệu: tách số ước tính khỏi số thực đo.", "披露依據：分開比較估算和實測數字。"],
  G4: ["Missing evidence: attach a page and quote for each claim.", "Thiếu bằng chứng: bổ sung trang và trích dẫn cho từng thông tin.", "缺少證據：為每項陳述補上頁碼和引文。"],
  G5: ["Publication date: check the original document and record the date.", "Ngày công bố: kiểm tra tài liệu gốc và ghi lại ngày công bố.", "公布日期：查閱原文件並記錄公布日期。"],
  G6: ["Different figures for the same period: compare the table headings, scope and calculation methods.", "Số liệu khác nhau trong cùng kỳ: đối chiếu tiêu đề bảng, phạm vi và cách tính.", "同期數字有差異：核對表頭、範圍和計算方法。"],
  G7: ["Source quotation: reopen the cited page and check the exact wording.", "Trích dẫn: mở lại trang nguồn và kiểm tra nguyên văn.", "原文引述：重開所引頁面，逐字核對。"],
  G8: ["Commitment and reported result: ask the issuer to explain the difference.", "Cam kết và kết quả công bố: đề nghị tổ chức phát hành giải thích chênh lệch.", "承諾與公布結果：請發行人解釋差異。"],
  G9: ["Change between periods: check the units and reporting scope.", "Thay đổi giữa các kỳ: kiểm tra đơn vị và phạm vi báo cáo.", "跨期變動：核對單位和披露範圍。"],
  other: ["Source check: compare the linked claims with the cited pages.", "Nguồn: đối chiếu thông tin liên quan với các trang trích dẫn.", "來源：對照相關陳述與所引頁面。"],
} as const;

const language = { en: 0, vi: 1, zh: 2 } as const;
const machine = {
  YES: ["alert proposed", "đề xuất cảnh báo", "建議發出警報"],
  NEEDS_REVIEW: ["review requested", "đề nghị đối chiếu", "建議覆核"],
  NO: ["no alert proposed", "không đề xuất cảnh báo", "未建議發出警報"],
};
const decisions = new Map([
  ["SUPPORTED", ["supported", "có bằng chứng hỗ trợ", "有證據支持"]],
  ["CONTRADICTED", ["contradicted", "có mâu thuẫn", "有矛盾"]],
  ["UNVERIFIED", ["unverified", "chưa xác minh", "未核實"]],
  ["OUTDATED", ["outdated", "đã lỗi thời", "已過時"]],
]);

type Claim = ReportFindingInput;
type Finding = ReportGraphFindingInput;

function periodEnd(period: string) {
  const match = /^as of (\d\d?) ([A-Z][a-z]+) (\d{4})$/.exec(period);
  if (!match) return;
  const month = "January February March April May June July August September October November December".split(" ").indexOf(match[2]) + 1;
  return `${match[3]}-${String(month).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
}

// A publication cutoff is not a reporting period. A period-end request can
// name a date only if it is also printed in the cited allocation statement.
function allocationDate(row: Finding, claims: Claim[], locale: ReportLocale) {
  const status = claims.filter((claim) => claim.metricName === "Allocation status" && claim.basis === "REPORTED_ACTUAL");
  if (status.length !== 1 || status[0].uncertainty) return;
  const claim = status[0];
  const date = periodEnd(claim.reportingPeriod);
  if (!date) return;
  const cited = claim.evidence.some((item) => item.evidenceId && row.evidenceIds.includes(item.evidenceId) &&
    item.publicationDate && publishedBy(date, item.publicationDate) &&
    item.quote.replace(/\s+/g, " ").includes(` ${claim.reportingPeriod}.`));
  if (cited) return locale === "vi" ? date.split("-").reverse().join("/") : date;
}

// Only quote-backed endpoints are printed. Do not copy a calculated delta,
// reporting date or unit from a graph reason, even when both claims are in scope.
function comparison(row: Finding, claims: Claim[], locale: ReportLocale) {
  const allocation = row.rule === "R2";
  if (!allocation && row.rule !== "R3") return;
  const pair = allocation ? claims : claims.filter((c) => c.metricName === "Estimated annual avoided emissions");
  if (pair.length !== 2) return;
  const [a, b] = pair;
  if (!a.metricName || a.metricName !== b.metricName || a.scope !== b.scope || a.scopeDescription !== b.scopeDescription ||
      a.unit !== b.unit || a.unit !== (allocation ? "HK$ million" : "tCO2e/year") ||
      a.basis !== b.basis || a.basis !== (allocation ? "REPORTED_ACTUAL" : "ESTIMATE") ||
      a.reportingPeriod === b.reportingPeriod) return;

  const endpoint = (claim: Claim) => {
    if (claim.uncertainty || claim.reconciliation.some((issue) => issue.severity === "REVIEW")) return;
    const cited = claim.evidence.filter((e) => e.evidenceId && row.evidenceIds.includes(e.evidenceId));
    if (cited.length !== 1 || !cited[0].publicationDate) return;
    const { quote, publicationDate } = cited[0];
    const period = periodEnd(claim.reportingPeriod);
    if (!period || !publishedBy(period, publicationDate)) return;
    if (allocation && !quote.includes(`(${claim.reportingPeriod})`)) return;
    const pattern = allocation
      ? /\b(?<bond>\d{4} Green Bond):\s*HK\$(?<number>\d{1,3}(?:,\d{3})+|\d+) million\b/g
      : /^(?<number>\d{1,3}(?:,\d{3})+|\d+) tonnes of CO2e avoided annually\.?$/g;
    const matches = [...quote.normalize("NFKC").trim().matchAll(pattern)]
      .map((match) => match.groups!)
      .filter(({ number }) => number.replaceAll(",", "") === claim.valueRaw.replaceAll(",", ""));
    if (matches.length !== 1 || !/^(?:\d{1,3}(?:,\d{3})+|\d+)$/.test(claim.valueRaw)) return;
    return { number: matches[0].number, bond: matches[0].bond, publicationDate, period };
  };
  const left = endpoint(a);
  const right = endpoint(b);
  if (!left || !right || left.bond !== right.bond) return;
  const ordered = left.period < right.period ? [left, right] : [right, left];
  if (left.period === right.period || ordered[0].publicationDate >= ordered[1].publicationDate) return;
  const values = ordered.map((entry) => formatDecimalLocalized(entry.number.replaceAll(",", ""), locale));
  if (values[0] === values[1]) return;
  const i = language[locale];
  const topic = allocation
    ? (a.scopeDescription === "T2 Concourse" ? ["T2 Concourse allocation", "Vốn phân bổ cho T2 Concourse", "T2 Concourse 資金分配"] : ["Project allocation", "Vốn phân bổ cho dự án", "項目資金分配"])
    : ["Estimated annual avoided emissions", "Lượng phát thải tránh được ước tính hằng năm", "估算每年避免的排放量"];
  const units = allocation ? ["HK$ million", "triệu HK$", "百萬港元"] : ["tCO₂e/year", "tCO₂e/năm", "tCO₂e/年"];
  return `${topic[i]}${locale === "zh" ? "：" : ": "}${values.join(" → ")} ${units[i]}`;
}

/** Shared by the live selection, the local evidence export and the immutable
 * generated report frame. The model never supplies or edits these lines. */
export function reportBrief(request: ReportRequest) {
  const locale = request.locale ?? "en";
  const i = language[locale];
  const labels = reportText[locale];
  const heading = ["Exception summary", "Tóm tắt ngoại lệ", "例外事項摘要"][i];
  const state = reportAnalysisState(request);
  const claims = new Map(request.findings.map((claim) => [claim.claimId, claim]));
  const rows = request.analysis?.findings ?? [];
  const pending = rows.filter((row) => !row.reviewDecision).length;
  const reviewed = rows.length - pending;
  const count = rows.filter((row) => row.alertDecision !== "NO").length;
  const review = [
    `The system flagged ${count} ${count === 1 ? "finding" : "findings"} for follow-up. Human decisions: ${pending} pending, ${reviewed} recorded.`,
    `Máy đề xuất đối chiếu ${count} phát hiện. Người rà soát đã ghi ${reviewed} quyết định, còn ${pending} phát hiện chờ duyệt.`,
    `系統建議跟進 ${count} 項發現。人工覆核：${pending} 項待覆核，${reviewed} 項已有決定。`,
  ][i];
  const hint = state === "no-analysis" ? ["Run a comparison to identify exceptions.", "Chạy so sánh để tìm ngoại lệ.", "請執行比較以找出例外事項。"][i]
    : state === "no-match" ? ["Select all claims cited by a finding.", "Chọn đủ các thông tin mà phát hiện trích dẫn.", "請選取該項發現所引用的所有陳述。"][i] : "";
  const lead = [state !== "attached" && labels[state], claims.size ? hint : labels.select, rows.length && review].filter(Boolean).join(" ");
  const items: { text: string; detail: string }[] = [];
  const rank = (row: Finding) => row.effectiveAlertDecision === "YES" ? 0 : row.effectiveAlertDecision === "NEEDS_REVIEW" ? 1 : row.alertDecision !== "NO" ? 2 : 3;
  for (const row of [...rows].sort((a, b) => rank(a) - rank(b))) {
    const linked = row.claimIds.map((id) => claims.get(id)).filter((c): c is Claim => Boolean(c));
    if (!linked.length || linked.length !== row.claimIds.length || linked.some((c) =>
      c.evidence.some((e) => !publishedBy(e.publicationDate, request.asOfDate)))) continue;
    const change = comparison(row, linked, locale);
    if (!change && rank(row) === 3) continue;
    const rule = Object.hasOwn(checks, row.rule) ? row.rule as keyof typeof checks : "other";
    const date = rule === "R4" ? allocationDate(row, linked, locale) : undefined;
    const check = date ? checks[rule][i].replace(/[:：]/, ` (${date})$&`) : checks[rule][i];
    // A reviewer may have closed a machine alert. Keep its history without
    // telling the reader the reviewer still wants the action taken.
    const closed = row.reviewDecision && row.effectiveAlertDecision === "NO";
    const text = row.effectiveAlertDecision === "NO" && change ? change : closed ? check.split(/[:：]/)[0] : check;
    const decision = decisions.get(row.reviewDecision ?? "")?.[i] ?? ["pending", "chờ rà soát", "待覆核"][i];
    const colon = locale === "zh" ? "：" : ": ";
    const signal = `${["Machine", "Máy", "系統"][i]}${colon}${machine[row.alertDecision][i]} · ${["Human review", "Người rà soát", "人工覆核"][i]}${colon}${decision}`;
    const ref = /^[A-Za-z0-9-]{1,90}$/.test(row.findingId) ? ` · ${row.findingId}` : "";
    items.push({ text, detail: signal + ref });
    if (items.length === 3) break;
  }
  return { heading, lead, items };
}

export function reportBriefMarkdown(request: ReportRequest) {
  const { heading, lead, items } = reportBrief(request);
  const note = reportAnalysisState(request) === "attached" ? reportText[request.locale ?? "en"].attached : "";
  return [`## ${heading}`, lead, items.map(({ text, detail }) => `- ${text} (${detail})`).join("\n"), note].filter(Boolean).join("\n\n");
}
