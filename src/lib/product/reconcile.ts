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
  { codes: ["USD"], pattern: /US\$|\bUSD(?=\d|\b)/i },
  { codes: ["HKD"], pattern: /HK\$|\bHKD(?=\d|\b)/i },
  { codes: ["CNY", "RMB"], pattern: /\b(?:CNY|RMB)(?=\d|\b)/i },
  { codes: ["EUR"], pattern: /€|\bEUR(?=\d|\b)/i },
  { codes: ["GBP"], pattern: /£|\bGBP(?=\d|\b)/i },
  { codes: ["JPY"], pattern: /¥|\b(?:JPY|JP¥)(?=\d|\b)/i },
  { codes: ["SGD"], pattern: /S\$|\bSGD(?=\d|\b)/i },
  { codes: ["AUD"], pattern: /A\$|\bAUD(?=\d|\b)/i },
  { codes: ["CHF"], pattern: /\bCHF(?=\d|\b)/i },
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

/** Mirrors the server's _parse_num: signed decimal, thousands groups or exponent. */
function parseNumeric(raw: string): number | null {
  const text = normalizeQuote(raw).replace(/\s+/g, "");
  if (!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+-]?\d{1,2})?$/.test(text)) return null;
  const value = Number(text.replace(/,/g, ""));
  return Number.isFinite(value) && Math.abs(value) < 1e100 ? value : null;
}

/** Scale implied by a unit string: "billion", "bn", "million", "m", "thousand", "k". */
function scaleOf(unit: string): number {
  const text = norm(unit);
  if (/\b(?:billion|bn)\b/.test(text)) return 1e9;
  if (/\b(?:million|mn|mm)\b/.test(text)) return 1e6;
  if (/\b(?:thousand|k)\b/.test(text)) return 1e3;
  return 1;
}

/**
 * Value literals as whole numbers, never a digit run inside a larger number
 * ("100" must not match "29,100" or "100,000"). A trailing sentence full stop
 * is allowed.
 */
function numericLiterals(text: string): { value: number; raw: string }[] {
  const out: { value: number; raw: string }[] = [];
  const pattern = /(?<![\d.,])[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?!(?:\d|\.\d|,\d))/g;
  for (const match of text.matchAll(pattern)) {
    const value = parseNumeric(match[0]);
    if (value !== null) out.push({ value, raw: match[0] });
  }
  return out;
}

/** True when `valueRaw` (a numeric or qualitative value) appears in `text` as a whole token. */
export function valueAppearsIn(valueRaw: string, text: string): boolean {
  const claimed = parseNumeric(valueRaw);
  const haystack = norm(text);
  if (claimed !== null) return numericLiterals(haystack).some((literal) => literal.value === claimed);
  const needle = norm(valueRaw);
  return Boolean(needle) && haystack.includes(needle);
}

/**
 * Exact decimal parsing for display arithmetic (no binary floating point).
 * Accepts grouped or plain decimal literals with an optional sign; returns
 * null for anything else so a qualitative value is never turned into a number.
 */
export type DecimalValue = { sign: 1 | -1; units: bigint; scale: number };

export function parseDecimalValue(raw: string): DecimalValue | null {
  const text = normalizeQuote(raw).replace(/\s+/g, "");
  const match = /^([+-]?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) return null;
  const fraction = match[3] ?? "";
  const digits = `${match[2].replace(/,/g, "")}${fraction}`;
  if (digits.length > 80) return null;
  const units = BigInt(digits);
  if (units === 0n) return { sign: 1, units: 0n, scale: fraction.length };
  return { sign: match[1] === "-" ? -1 : 1, units, scale: fraction.length };
}

function signedUnits(value: DecimalValue, scale: number): bigint {
  const scaled = value.units * 10n ** BigInt(scale - value.scale);
  return value.sign < 0 ? -scaled : scaled;
}

function formatScaled(value: bigint, scale: number): string {
  const negative = value < 0n;
  const digits = (negative ? -value : value).toString().padStart(scale + 1, "0");
  const whole = scale ? digits.slice(0, -scale) : digits;
  const fraction = scale ? digits.slice(-scale).replace(/0+$/, "") : "";
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}

/**
 * Exact change between two printed values: absolute delta at the finer scale
 * and percent change (2 decimals, half away from zero). Returns null when
 * either value is not a plain decimal; a zero start yields a null percent.
 */
export function decimalChange(
  startRaw: string,
  endRaw: string,
): { delta: string; percent: string | null } | null {
  const start = parseDecimalValue(startRaw);
  const end = parseDecimalValue(endRaw);
  if (!start || !end) return null;
  const scale = Math.max(start.scale, end.scale);
  const startUnits = signedUnits(start, scale);
  const endUnits = signedUnits(end, scale);
  const diff = endUnits - startUnits;
  const delta = formatScaled(diff, scale);
  if (startUnits === 0n) return { delta, percent: null };
  // Percent = diff / |start| * 100, calculated as an integer with 2 decimals.
  const basis = startUnits < 0n ? -startUnits : startUnits;
  const numerator = diff * 10_000n; // hundredths of a percent, times basis
  const rounded = numerator / basis;
  const remainder = numerator % basis;
  const absBasis = basis < 0n ? -basis : basis;
  const adjusted =
    remainder !== 0n && (remainder < 0n ? -remainder : remainder) * 2n >= absBasis
      ? rounded + (numerator < 0n ? -1n : 1n)
      : rounded;
  return { delta, percent: formatScaled(adjusted, 2) };
}

/**
 * Locale-aware grouping for a decimal string without converting it to a
 * floating-point number (large figures keep every digit).
 */
export function formatDecimalLocalized(
  value: string,
  locale: "en" | "vi" | "zh",
  options: { grouping?: boolean; signed?: boolean } = {},
): string {
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) return value;
  const negative = match[1] === "-";
  const localeTag = locale === "vi" ? "vi-VN" : locale === "zh" ? "zh-HK" : "en-US";
  const whole = options.grouping === false
    ? match[2]
    : new Intl.NumberFormat(localeTag, { maximumFractionDigits: 0 }).format(BigInt(match[2]));
  const sign = negative ? "-" : options.signed && match[1] === "+" ? "+" : "";
  const decimalSeparator = locale === "vi" ? "," : ".";
  return `${sign}${whole}${match[3] ? `${decimalSeparator}${match[3]}` : ""}`;
}

function valueFound(valueRaw: string, unit: string, quoteText: string, pageText: string) {
  const claimed = parseNumeric(valueRaw);
  if (claimed !== null) {
    const scale = scaleOf(unit);
    const targets = scale === 1 ? [claimed] : [claimed, claimed * scale];
    const hit = (text: string) => {
      const literals = numericLiterals(text);
      return literals.some((literal) => targets.some((target) => Math.abs(literal.value - target) <= Math.abs(target) * 1e-12));
    };
    return { inQuote: hit(quoteText), onPage: hit(pageText), numeric: true };
  }
  const needle = norm(valueRaw);
  return { inQuote: quoteText.includes(needle), onPage: pageText.includes(needle), numeric: false };
}

function containsUnitToken(text: string, token: string): boolean {
  if (token.length <= 2)
    return new RegExp(`(?<![a-z0-9])${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`).test(text);
  return text.includes(token);
}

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

  const claimNumeric = parseNumeric(claim.valueRaw);
  const hasNumericValue = claimNumeric !== null;
  if (!hasNumericValue) return issues;

  if (claim.valueRaw.trim()) {
    const found = valueFound(claim.valueRaw, claim.unit, quoteText, pageText);
    if (!found.inQuote) {
      issues.push(
        found.onPage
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
      return pattern
        ? !(pattern.test(quoteText) || pattern.test(pageText))
        : !containsUnitToken(quoteText, token) && !containsUnitToken(pageText, token);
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
