import { z } from "zod";
import { SCHEMA_VERSION } from "./contracts.ts";

export const REPORT_PROMPT_VERSION = "report-v1";
export const REPORT_MAX_FINDINGS = 60;

export type ReportFindingInput = {
  claimId: string;
  text: string;
  eventType: string;
  scope: string;
  scopeDescription: string;
  basis: string;
  reportingPeriod: string;
  metricName: string;
  valueRaw: string;
  unit: string;
  uncertainty: { kind: string; reason: string } | null;
  reviewDecision: string | null;
  reviewReason: string | null;
  reconciliation: { code: string; severity: string; message: string }[];
  evidence: {
    documentTitle: string;
    documentType: string;
    publisher: string;
    publicationDate: string | null;
    page: number;
    quote: string;
  }[];
};

export type ReportRequest = {
  title: string;
  asOfDate: string | null;
  findings: ReportFindingInput[];
};

/** Validates the report request at the server boundary. */
export const reportRequestSchema = z.object({
  title: z.string().min(1).max(200),
  asOfDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => {
      const parsed = new Date(`${value}T00:00:00.000Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    }, "Not a real calendar date.")
    .nullable(),
  findings: z
    .array(
      z.object({
        claimId: z.string().min(1).max(120),
        text: z.string().min(1).max(2000),
        eventType: z.string().min(1).max(60),
        scope: z.string().min(1).max(40),
        scopeDescription: z.string().min(1).max(600),
        basis: z.string().min(1).max(40),
        reportingPeriod: z.string().max(200),
        metricName: z.string().max(300),
        valueRaw: z.string().max(600),
        unit: z.string().max(120),
        uncertainty: z
          .object({ kind: z.string().min(1).max(40), reason: z.string().min(1).max(600) })
          .nullable(),
        reviewDecision: z.string().max(40).nullable(),
        reviewReason: z.string().max(5000).nullable(),
        reconciliation: z
          .array(
            z.object({
              code: z.string().min(1).max(60),
              severity: z.string().min(1).max(20),
              message: z.string().min(1).max(600),
            }),
          )
          .max(30),
        evidence: z
          .array(
            z.object({
              documentTitle: z.string().min(1).max(500),
              documentType: z.string().min(1).max(60),
              publisher: z.string().max(250),
              publicationDate: z.string().max(20).nullable(),
              page: z.number().int().positive(),
              quote: z.string().min(1).max(20000),
            }),
          )
          .min(1)
          .max(10),
      }),
    )
    .max(REPORT_MAX_FINDINGS),
});

const BASIS_LABELS: Record<string, string> = {
  REPORTED_ACTUAL: "Reported fact",
  COMMITMENT: "Commitment",
  ESTIMATE: "Estimate",
  REVIEW_OPINION: "Reviewer opinion",
  SEARCH_OBSERVATION: "Search observation",
  UNKNOWN: "Basis not stated",
};

export function basisLabel(basis: string): string {
  return BASIS_LABELS[basis] ?? basis;
}

const REPORT_RULES = [
  "You write a conservative green-bond disclosure review report in Markdown from the supplied findings only.",
  "Use only the supplied findings and evidence. Never add outside knowledge, numbers, dates or conclusions.",
  "Cite every factual statement with the exact citation form [Doc: <document title>, p.<page>] taken from the finding's evidence. Never cite a document or page that was not supplied.",
  "Label each finding's basis: REPORTED_ACTUAL = reported fact, COMMITMENT = commitment, ESTIMATE = estimate, REVIEW_OPINION = reviewer opinion. Do not merge different bases.",
  "A finding with reviewDecision null is pending human review and not verified. Never call it verified, supported, confirmed, contradicted or outdated, and never turn it into a verification conclusion.",
  "A finding with a reviewDecision may state 'Human review: <decision> — <reason>'. Never upgrade, soften or invent a review decision.",
  "Include reconciliation issues as open items for human review; do not resolve them yourself.",
  "Never conclude greenwashing, fraud, breach, compliance or give investment, legal or financial advice. Do not use the words greenwashing, fraud or breach anywhere in the report, not even in a disclaimer; say 'the report makes no findings on such matters' instead.",
  "Structure: a title, '## Scope and sources', '## Findings', '## Open items for human review', '## Limitations'. Mention that automated graph analysis has not been run and that extraction is machine-proposed.",
  "Return Markdown only. No code fences, no JSON.",
].join("\n");

export function buildReportMessages(request: ReportRequest): {
  role: "system" | "user";
  content: string;
}[] {
  const blocks = request.findings.map((finding, index) => {
    const review = finding.reviewDecision
      ? `Human review: ${finding.reviewDecision} — ${finding.reviewReason ?? ""}`
      : "Human review: PENDING (not verified)";
    const evidence = finding.evidence
      .map(
        (item) =>
          `  Evidence [Doc: ${item.documentTitle}, p.${item.page}] (${item.documentType}; publisher ${item.publisher || "UNKNOWN"}; publication date ${item.publicationDate ?? "UNKNOWN"}):\n    > ${item.quote.replace(/\n/g, "\n    > ")}`,
      )
      .join("\n");
    const issues = finding.reconciliation.length
      ? finding.reconciliation.map((issue) => `  - ${issue.code}: ${issue.message}`).join("\n")
      : "  - none detected";
    const uncertainty = finding.uncertainty
      ? `${finding.uncertainty.kind}: ${finding.uncertainty.reason}`
      : "none flagged (not a verification confidence)";
    return [
      `### Finding ${index + 1} (claim ${finding.claimId})`,
      `Text: ${finding.text}`,
      `Basis: ${basisLabel(finding.basis)} (${finding.basis})`,
      `Category: ${finding.eventType}; Scope: ${finding.scope} — ${finding.scopeDescription}`,
      `Reporting period: ${finding.reportingPeriod || "UNKNOWN"}; Metric: ${finding.metricName || "UNKNOWN"}; Value: ${finding.valueRaw || "UNKNOWN"} ${finding.unit || ""}`.trim(),
      `Extraction uncertainty: ${uncertainty}`,
      review,
      "Reconciliation issues:",
      issues,
      "Evidence:",
      evidence,
    ].join("\n");
  });

  return [
    { role: "system", content: REPORT_RULES },
    {
      role: "user",
      content: [
        `Report title: ${request.title}`,
        `Replay as-of date: ${request.asOfDate ?? "none (document review)"}`,
        `Findings supplied: ${request.findings.length}`,
        "",
        ...blocks,
      ].join("\n\n"),
    },
  ];
}

/** The sentence (or line) containing a match, used to tell disclaimers from conclusions. */
function sentenceAround(text: string, index: number, length: number): string {
  let start = index;
  while (start > 0 && !/[\n.?!]/.test(text[start - 1])) start -= 1;
  let end = index + length;
  while (end < text.length && !/[\n.?!]/.test(text[end])) end += 1;
  return text.slice(start, end);
}

/**
 * A sentence that disclaims a topic ("makes no findings on ... greenwashing")
 * is not a conclusion. Affirmative sentences, including "is not in breach",
 * do not match and stay rejected.
 */
function isDisclaimerSentence(sentence: string): boolean {
  const s = sentence.toLowerCase();
  if (/\bno\s+(findings?|assessments?|allegations?|conclusions?|determinations?|claims?|judg\w*)\b/.test(s))
    return true;
  if (
    /\b(does|do|did|is|are|was|were|makes?|made|constitutes?|provides?|offers?|expresses?|reaches?|draws?|contains?|includes?)\b[^.;]{0,40}\b(no|not|never|without|neither|nor)\b[^.;]{0,90}\b(assess\w*|evaluat\w*|determin\w*|constitut\w*|alleg\w*|findings?|conclusions?|judg\w*|stat\w*|opinions?|address\w*|cover\w*|includ\w*|mak\w*|offer\w*|provid\w*|express\w*|reach\w*|draw\w*|claims?)\b/.test(
      s,
    )
  )
    return true;
  if (
    /\b(without|never)\b[^.;]{0,40}\b(assess\w*|evaluat\w*|determin\w*|alleg\w*|findings?|conclusions?|judg\w*|stat\w*|opinions?|making|reaching|expressing|drawing)\b/.test(
      s,
    )
  )
    return true;
  return false;
}

/**
 * Conservative post-check of model output. A successful HTTP response is not
 * proof the report is usable, so citations and prohibited conclusions are
 * verified before the report is shown or saved.
 */
export function validateReportOutput(
  markdown: string,
  findings: ReportFindingInput[],
): { ok: boolean; problem?: string } {
  const text = markdown.trim();
  if (!text) return { ok: false, problem: "The model returned an empty report." };
  if (text.startsWith("```")) return { ok: false, problem: "The report was wrapped in a code fence." };
  if (text.length > 120_000) return { ok: false, problem: "The report is unexpectedly long." };

  const allowed = new Set<string>();
  for (const finding of findings)
    for (const item of finding.evidence)
      allowed.add(`${item.documentTitle.trim().toLowerCase()}::${item.page}`);

  const citations = [...text.matchAll(/\[Doc:\s*([^,\]]+?),\s*p\.\s*(\d+)\]/g)];
  if (findings.length && !citations.length)
    return { ok: false, problem: "The report contains no source citations." };
  for (const match of citations) {
    const key = `${match[1].trim().toLowerCase()}::${Number(match[2])}`;
    if (!allowed.has(key))
      return { ok: false, problem: `The report cites a source that was not supplied: ${match[0]}` };
  }

  // Prohibited conclusions are rejected unless the sentence is explicitly a
  // disclaimer ("makes no findings on ... greenwashing, fraud, breach").
  const banned = /\b(greenwash\w*|fraud\w*|breach(?:es|ed)?)\b/gi;
  for (const match of text.matchAll(banned)) {
    const index = match.index ?? 0;
    const sentence = sentenceAround(text, index, match[0].length);
    if (!isDisclaimerSentence(sentence))
      return { ok: false, problem: `The report contains a prohibited conclusion: "${match[0]}".` };
  }

  const decisionTokens = ["SUPPORTED", "CONTRADICTED", "OUTDATED", "UNVERIFIED"];
  const present = new Set(findings.map((row) => row.reviewDecision).filter(Boolean));
  for (const token of decisionTokens) {
    if (!present.has(token) && new RegExp(`\\b${token}\\b`).test(text))
      return {
        ok: false,
        problem: `The report states a review decision (${token}) that no selected finding has.`,
      };
  }

  // An unreviewed finding must never be presented as verified. "not verified",
  // "not yet confirmed" and "pending" are fine; an affirmative statement is not.
  const hasPending = findings.some((row) => !row.reviewDecision);
  if (hasPending) {
    for (const match of text.matchAll(/\b(verified|confirmed)\b/gi)) {
      const index = match.index ?? 0;
      const prefix = text.slice(Math.max(0, index - 48), index).toLowerCase();
      const negated = /\b(not|never|no|nor|neither|without|none|cannot|pending)\b/.test(prefix);
      if (!negated)
        return {
          ok: false,
          problem: `The report calls an unreviewed finding "${match[1]}".`,
        };
    }
  }
  return { ok: true };
}

export function reportInputHash(parts: {
  request: ReportRequest;
  model: string;
  promptVersion?: string;
}): string {
  return JSON.stringify({
    schemaVersion: SCHEMA_VERSION,
    model: parts.model,
    promptVersion: parts.promptVersion ?? REPORT_PROMPT_VERSION,
    request: parts.request,
  });
}
