import type { AnalysisFinding, Workspace } from "./contracts.ts";
import { findingState } from "./analysis.ts";
import type { ReportLocale } from "./report-locales.ts";

export function financingContext(workspace: Workspace, finding: AnalysisFinding) {
  if (!finding.id.startsWith("F-R4-")) return;
  const linked = workspace.claims.filter(c => finding.claimIds.includes(c.id));
  if (!linked.length || linked.length !== finding.claimIds.length || linked.some(c =>
    c.scope !== "BOND" || !c.bondId || c.bondId !== linked[0].bondId || c.issuerId !== linked[0].issuerId ||
    c.basis !== "REPORTED_ACTUAL" || c.extractionUncertainty)) return;
  function one(metric: string) {
    const matches = linked.filter(c => c.metricName === metric);
    if (matches.length !== 1) return;
    const claim = matches[0];
    const doc = workspace.documents.find(d => d.id === claim.documentId && d.issuerId === claim.issuerId);
    if (!doc?.publicationDate || !claim.eventDate || claim.eventDate > doc.publicationDate) return;
    const quotes = workspace.evidence.filter(e => e.documentId === claim.documentId &&
      claim.evidenceIds.includes(e.id) && finding.evidenceIds.includes(e.id)).map(e => e.quote.trim());
    return {claim, date: claim.eventDate, quotes};
  }
  const a = one("Share of new financing"), b = one("Share of refinancing"), end = one("Allocation status");
  if (!a || !b || !end || a.date !== b.date || a.date >= end.date || a.claim.documentId !== b.claim.documentId) return;
  const x = a.claim.valueRaw, y = b.claim.valueRaw;
  if (![a.claim,b.claim].every(c => c.unit === "%" && /^\d{1,3}$/.test(c.valueRaw)) || Number(x)+Number(y)!==100 ||
      !a.quotes.includes(`New financing ${x}%`) || !b.quotes.includes(`Refinancing ${y}%`)) return;
  const date = new Date(end.date+"T00:00:00Z");
  if (!Number.isFinite(date.valueOf())) return;
  const period = `as of ${date.toLocaleDateString("en-GB", {day:"numeric", month:"long", year:"numeric", timeZone:"UTC"})}`;
  if (!end.quotes.some(q => q.includes(` ${period}.`))) return;
  return { x, y, prior: a.date, latest: end.date };
}

export function financingQuestion(context: ReturnType<typeof financingContext>, locale: ReportLocale) {
  if (!context) return;
  const {x, y, prior, latest} = context;
  return {
    en:`On ${prior}, new financing accounted for ${x}% and refinancing for ${y}%. Did this split still apply on ${latest}? Please confirm the period-end percentages and cite the page and calculation table.`,
    vi:`Tại ${prior}, tài trợ mới chiếm ${x}% và tái tài trợ chiếm ${y}%. Đến ${latest}, tỷ lệ này còn giữ nguyên không? Xin xác nhận tỷ lệ cuối kỳ và chỉ rõ trang, bảng tính làm căn cứ.`,
    zh:`截至 ${prior}，新融資佔 ${x}%，再融資佔 ${y}%。截至 ${latest}，比例是否維持不變？請確認期末比例，並註明相關頁碼及計算表。`,
  }[locale];
}

/** Compare machine observations, never human adjudications or transient run IDs. */
export function repeatedSignal(current: AnalysisFinding, earlier: AnalysisFinding[]) {
  const signature = (row: AnalysisFinding) => JSON.stringify([row.id, row.status, row.alertDecision,
    row.reason, row.nextAction, [...row.claimIds].sort(), [...row.evidenceIds].sort()]);
  const expected = signature(current);
  return earlier.some(row => signature(row) === expected);
}

/** Draft only for a single identifiable issuer; no sending or bulk cross-issuer export. */
export function followUpRows(workspace: Workspace, findings: AnalysisFinding[]) {
  return findings.flatMap(finding => {
    if (findingState(workspace, finding).alertDecision === "NO") return [];
    const claims = workspace.claims.filter(c => finding.claimIds.includes(c.id));
    const issuer = workspace.issuers.find(i => i.id === claims[0]?.issuerId);
    if (!issuer || claims.length !== finding.claimIds.length || claims.some(c => c.issuerId !== issuer.id)) return [];
    const references = workspace.evidence.flatMap(e => {
      if (!finding.evidenceIds.includes(e.id) || !claims.some(c => c.documentId === e.documentId && c.evidenceIds.includes(e.id))) return [];
      const doc = workspace.documents.find(d => d.id === e.documentId && d.issuerId === issuer.id);
      return doc ? [`${doc.title} · p.${e.page}`] : [];
    });
    return [{ id: finding.id, issuer, references: [...new Set(references)], financing: financingContext(workspace, finding),
      metrics: [...new Set(claims.map(c => c.metricName).filter(Boolean))].join(", "),
      dates: [...new Set(claims.map(c => c.eventDate).filter(Boolean))].sort().join(" → ") }];
  });
}
