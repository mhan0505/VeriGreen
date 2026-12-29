import type { Claim, Workspace } from "./contracts.ts";
import { normalizeQuote } from "./workspace.ts";

/**
 * Source-grounded reconciliation for numeric claims. It never edits a claim:
 * each finding is an issue for human review. Quote-vs-page rejection stays in
 * validateWorkspace/validateExtractedClaims and is independent of this step.
 */
export type ReconciliationCode =
  | "VALUE_NOT_IN_QUOTE"
  | "VALUE_NOT_ON_PAGE"
  | "UNIT_MISSING"
  | "UNIT_NOT_FOUND"
  | "CURRENCY_CONFLICT"
  | "PERIOD_MISSING"
  | "PERIOD_NOT_FOUND"
  | "SCOPE_NOT_BOND";

export type ReconciliationIssue = {
  code: ReconciliationCode;
  field: "valueRaw" | "unit" | "reportingPeriod" | "scope";
  severity: "REVIEW" | "INFO";
  message: string;
};

const CURRENCY_ALIASES: { codes: string[]; pattern: RegExp }[] = [
  { codes: ["USD"], pattern: /US\$|\bUSD\b/i },
  { codes: ["HKD"], pattern: /HK\$|\bHKD\b/i },
  { codes: ["CNY", "RMB"], pattern: /\bCNY\b|\bRMB\b/i },
  { codes: ["EUR"], pattern: /€|\bEUR\b/i },
  { codes: ["GBP"], pattern: /£|\bGBP\b/i },
  { codes: ["JPY"], pattern: /¥|\bJPY\b/i },
  { codes: ["SGD"], pattern: /S\$|\bSGD\b/i },
  { codes: ["AUD"], pattern: /A\$|\bAUD\b/i },
  { codes: ["CHF"], pattern: /\bCHF\b/i },
];

function currenciesIn(text: string): string[] {
  const found: string[] = [];
  for (const alias of CURRENCY_ALIASES)
    if (alias.pattern.test(text)) for (const code of alias.codes) if (!found.includes(code)) found.push(code);
  return found;
}

function tokenPattern(token: string): RegExp | null {
  const alias = CURRENCY_ALIASES.find((row) => row.codes.includes(token.toUpperCase()));
  return alias ? alias.pattern : null;
}

function unitTokens(unit: string): string[] {
  return normalizeQuote(unit)
    .toLowerCase()
    .split(/[\s/,()]+/)
    .map((token) => token.replace(/[.;:]$/g, ""))
    .filter((token) => token.length >= 2);
}

const norm = (text: string) => normalizeQuote(text).toLowerCase();

export function reconcileClaim(
  claim: Claim,
  quotes: string[],
  pageTexts: string[],
): ReconciliationIssue[] {
  const issues: ReconciliationIssue[] = [];
  const quoteText = norm(quotes.join(" "));
  const pageText = norm(pageTexts.join(" "));

  if (claim.bondId && claim.scope !== "BOND") {
    issues.push({
      code: "SCOPE_NOT_BOND",
      field: "scope",
      severity: "INFO",
      message: `Scope is ${claim.scope} while a related bond is recorded. Do not read this figure as that bond's allocated amount.`,
    });
  }

  const hasNumericValue = /\d/.test(claim.valueRaw);
  if (!hasNumericValue) return issues;

  if (claim.valueRaw.trim()) {
    const value = norm(claim.valueRaw);
    if (!quoteText.includes(value)) {
      issues.push(
        pageText.includes(value)
          ? {
              code: "VALUE_NOT_IN_QUOTE",
              field: "valueRaw",
              severity: "REVIEW",
              message: `Value "${claim.valueRaw}" appears on the page but not inside the cited quote. Check the table row and cited span.`,
            }
          : {
              code: "VALUE_NOT_ON_PAGE",
              field: "valueRaw",
              severity: "REVIEW",
              message: `Value "${claim.valueRaw}" was not found on the cited page. Check the number as printed.`,
            },
      );
    }
  }

  const unit = normalizeQuote(claim.unit);
  if (!unit) {
    issues.push({
      code: "UNIT_MISSING",
      field: "unit",
      severity: "REVIEW",
      message: "Numeric value has no unit. Record the unit or currency exactly as printed.",
    });
  } else {
    const unitCurrencies = currenciesIn(unit);
    const sourceCurrencies = currenciesIn(`${quotes.join(" ")} ${pageTexts.join(" ")}`);
    if (
      unitCurrencies.length &&
      sourceCurrencies.length &&
      !unitCurrencies.some((code) => sourceCurrencies.includes(code))
    ) {
      issues.push({
        code: "CURRENCY_CONFLICT",
        field: "unit",
        severity: "REVIEW",
        message: `Unit names ${unitCurrencies.join("/")} but the cited source shows ${sourceCurrencies.join("/")}. Do not convert currencies automatically.`,
      });
    }
    const tokens = unitTokens(unit);
    const missing = tokens.filter((token) => {
      const pattern = tokenPattern(token);
      return pattern ? !(pattern.test(quoteText) || pattern.test(pageText)) : !quoteText.includes(token) && !pageText.includes(token);
    });
    if (tokens.length && missing.length === tokens.length) {
      issues.push({
        code: "UNIT_NOT_FOUND",
        field: "unit",
        severity: "REVIEW",
        message: `Unit "${unit}" was not found in the cited text. Confirm the unit on the page.`,
      });
    } else if (missing.length) {
      issues.push({
        code: "UNIT_NOT_FOUND",
        field: "unit",
        severity: "REVIEW",
        message: `Unit "${unit}" is only partly supported by the cited text (missing: ${missing.join(", ")}).`,
      });
    }
  }

  const period = normalizeQuote(claim.reportingPeriod);
  if (!period) {
    issues.push({
      code: "PERIOD_MISSING",
      field: "reportingPeriod",
      severity: "REVIEW",
      message: "Numeric claim has no reporting period. Record the period as stated in the source.",
    });
  } else {
    const periodNorm = norm(period);
    if (!quoteText.includes(periodNorm) && !pageText.includes(periodNorm)) {
      issues.push({
        code: "PERIOD_NOT_FOUND",
        field: "reportingPeriod",
        severity: "REVIEW",
        message: `Reporting period "${period}" does not appear on the cited page. Confirm the period and scope.`,
      });
    }
  }

  return issues;
}

/** Derived, deterministic checks for every claim in the workspace. */
export function workspaceReconciliation(workspace: Workspace): Map<string, ReconciliationIssue[]> {
  const result = new Map<string, ReconciliationIssue[]>();
  for (const claim of workspace.claims) {
    const evidence = claim.evidenceIds
      .map((ref) => workspace.evidence.find((row) => row.id === ref))
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
    const doc = workspace.documents.find((row) => row.id === claim.documentId);
    const quotes = evidence.map((row) => row.quote);
    const pages = evidence
      .map((row) => doc?.pages.find((page) => page.number === row.page)?.text ?? "")
      .filter(Boolean);
    result.set(claim.id, reconcileClaim(claim, quotes, pages));
  }
  return result;
}
