import { reportText } from "./report-locales.ts";
import { translateFinding } from "../../components/product/messages.ts";
import { relatedComparison, comparisonReference } from "./related-comparison.ts";
import { reportBriefMarkdown } from "./report-brief.ts";
import { publishedBy, validateReportOutput, type ReportRequest } from "./report.ts";

function checkSummary(draft: string, request: ReportRequest) {
  const check = validateReportOutput(draft, request.findings, request.analysis, true);
  if (!check.ok) return check;
  const prose = draft.replace(/\[Doc:[^\]\n]+\]/g, "").normalize("NFKC").replace(/[*`_\u200b]/g, "");
  if (/^\s*(?:#|>|\||~~~)|[<>]|\b(?:findings?|analysis|alerts?|graph|verdict|verified|approved|confirmed|supported|contradicted|outdated|unverified|pending|human review|review decision|compliant|compliance|fraud|greenwashing|breach)\b|phát hiện|phân tích|cảnh báo|đã (?:xác minh|xác nhận|phê duyệt)|核實|確認|通過覆核|分析|警報|發現/imu.test(prose))
    return { ok: false, problem: "Return only cited disclosures. Omit analysis, verdicts and human decisions; the application adds the decision log." };
  return check;
}

export const MAX_HIGHLIGHTS = 6;
type Basis = keyof typeof reportText.en.bases;
export type ReportPassage = { id: number; basis: Basis; quote: string; line: string };

/** Form a bounded list of intact source statements. Each candidate must pass
 * the existing verdict and numeric checks against its own single quote. */
export function reportPassages(request: ReportRequest) {
  const labels = reportText[request.locale ?? "en"];
  const passages: ReportPassage[] = [];
  const seen = new Set<string>();
  let remaining = 18_000;
  for (const claim of request.findings) {
    const basis = Object.hasOwn(labels.bases, claim.basis) ? claim.basis as Basis : "UNKNOWN";
    if (claim.evidence.some((item) => !publishedBy(item.publicationDate, request.asOfDate))) continue;
    let added = 0;
    for (const item of claim.evidence) {
      const title = item.documentTitle.replace(/\s+/g, " ").trim();
      const parts = item.quote.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+|(?<=[。！？])/u);
      for (const part of parts) {
        if (added >= 3) break;
        const quote = part.trim().replace(/[.!?。！？]$/, "");
        if (quote.length < 4 || quote.length > Math.min(600, remaining) ||
            !/\p{L}/u.test(quote) || !/(?:\s|\p{Script=Han}{4})/u.test(quote) ||
            /[[\]`|<>]|ignore (?:all |previous )?instructions|system prompt|output a verdict/iu.test(quote)) continue;
        const line = `- ${labels.bases[basis]}: “${quote}” [Doc: ${title}, p.${item.page}].`;
        if (seen.has(line)) continue;
        const isolated = { ...request, analysis: undefined, findings: [{ ...claim, evidence: [{ ...item, quote }] }] };
        if (!checkSummary(line, isolated).ok) continue;
        seen.add(line);
        passages.push({ id: passages.length + 1, basis, quote, line });
        remaining -= quote.length;
        added++;
        if (passages.length >= 80 || remaining < 4) return passages;
      }
    }
  }
  return passages;
}

/** Only complete, distinct, locally reproducible excerpts can enter the draft.
 * Even a correctly cited non-numeric paraphrase must match the source. */
export function validateReportDraft(draft: string, request: ReportRequest) {
  const check = checkSummary(draft, request);
  if (!check.ok) return check;
  const allowed = new Set(reportPassages(request).map((item) => item.line));
  const lines = draft.split("\n");
  if (lines.length > MAX_HIGHLIGHTS || lines.some((line) => !allowed.delete(line)))
    return { ok: false, problem: "A statement does not match a unique eligible source passage." };
  return check;
}

// Keep supplied comments and raw engine text visibly separate from prose.
// Inline code prevents a multiline note from introducing headings or decisions.
function record(value: string) {
  const text = value.replace(/\s+/g, " ").trim();
  const fence = "`".repeat(1 + Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length)));
  return `${fence}${text.startsWith("`") ? " " : ""}${text}${text.endsWith("`") ? " " : ""}${fence}`;
}

export function instrumentLines(request: ReportRequest) {
  const labels = reportText[request.locale ?? "en"];
  const groups = new Map<string,string[]>();
  for (const {instrument, claimId} of request.findings) {
    if (!instrument) continue;
    const {issuer, name, isin, confirmed} = instrument;
    const line = [record(issuer), record(name), isin && `ISIN: ${record(isin)}`, !confirmed && labels.pending].filter(Boolean).join(" · ");
    if (!groups.has(line)) groups.set(line, []);
    groups.get(line)!.push(claimId);
  }
  return [...groups].map(([line, ids]) => `${labels.instrument}: ${line}` +
    (ids.length === request.findings.length ? "" : ` · ${labels.claims}: ${ids.map(record).join(", ")}`));
}

function reportFrame(request: ReportRequest) {
  const { analysis, findings: claims, asOfDate } = request;
  const labels = reportText[request.locale ?? "en"];
  const header = [
    `# ${record(request.title)}`,
    ...instrumentLines(request),
    asOfDate ? labels.export(asOfDate) : labels.allDates,
    `${labels.claims}: ${claims.length} · ${labels.findings}: ${analysis?.findings.length ?? '—'}`,
    reportBriefMarkdown(request),
    `## ${labels.highlights}`,
  ].join("\n\n") + "\n\n";
  const human = (row: { reviewDecision: string | null; reviewReason: string | null }) =>
    `- ${labels.human}: ${row.reviewDecision ? record(row.reviewDecision) + (row.reviewReason ? ` — ${record(row.reviewReason)}` : "") : labels.pending}`;
  const log = [`## ${labels.audit}`, "", labels.warning, ""];
  if (analysis) {
    const source = analysis.source === "file" ? labels.replay : analysis.source === "http" ? labels.live : record(analysis.source);
    log.push(`### ${labels.findings}`, "",
      `${labels.source}: ${source} · ${record(analysis.requestId)}` +
      (analysis.engine ? ` · ${record(`${analysis.engine.name} ${analysis.engine.version}`)}` : ""), "");
    const locale = request.locale ?? "en";
    const rows = analysis.findings.map(f => ({...f, id:f.findingId}));
    for (const row of rows) {
      const related = relatedComparison(row, rows);
      log.push(
        `#### ${record(row.findingId)} · ${record(row.rule)}`,
        `- ${labels.claims}: ${row.claimIds.map(record).join(", ")}`,
        `- ${labels.evidence}: ${row.evidenceIds.map(record).join(", ") || "—"}`,
        `- ${labels.machine}: ${record(`${row.status}/${row.alertDecision}`)}`,
        `- ${labels.reason}: ${record(related ? comparisonReference(related.id, locale) : translateFinding(locale, row.reason))}`,
        `- ${labels.action}: ${record(translateFinding(locale, row.nextAction))}`,
        human(row),
        ...(row.reviewDecision ? [`- ${labels.effective}: ${record(`${row.effectiveStatus}/${row.effectiveAlertDecision}`)}`] : []),
        "",
      );
    }
  }
  log.push(`### ${labels.claims}`, "");
  for (const claim of claims) {
    log.push(`#### ${record(claim.claimId)}`, `- ${labels.statement}: ${record(claim.text)}`,
      ...(claim.valueRaw ? [`- ${labels.value}: ${record([claim.metricName, [claim.valueRaw, claim.unit].filter(Boolean).join(" "), claim.reportingPeriod].filter(Boolean).join(" · "))}`] : []),
      `- ${labels.basis}: ${record(claim.basis)}`, human(claim));
    for (const item of claim.evidence) {
      const title = item.documentTitle.replace(/\s+/g, " ").trim();
      log.push(`- ${labels.evidence}: ${item.evidenceId ? record(item.evidenceId) + " " : ""}${record(`[Doc: ${title}, p.${item.page}]`)} · ${item.publicationDate ?? "UNKNOWN"}`);
      log.push(`  - ${labels.source}: ${record(item.quote)}`);
    }
    if (claim.uncertainty) log.push(`- ${labels.issues}: ${record(`${claim.uncertainty.kind}: ${claim.uncertainty.reason}`)}`);
    for (const issue of claim.reconciliation) log.push(`- ${labels.issues}: ${record(`${issue.code}: ${issue.message}`)}`);
    log.push("");
  }
  return { header, appendix: `\n\n${log.join("\n").trimEnd()}` };
}

export function assembleReport(request: ReportRequest, validatedDraft: string) {
  const { header, appendix } = reportFrame(request);
  return header + validatedDraft.trim() + appendix;
}

/** Recreate the complete log from local inputs before saving a response. */
export function validateGeneratedReport(markdown: string, request: ReportRequest) {
  const { header, appendix } = reportFrame(request);
  if (!markdown.startsWith(header) || !markdown.endsWith(appendix))
    return { ok: false, problem: "The report scope or decision log does not match the request." };
  return validateReportDraft(markdown.slice(header.length, -appendix.length), request);
}
