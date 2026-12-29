import { SCHEMA_VERSION } from "./contracts.ts";
import {
  EXTRACTION_MAX_CHARS,
  EXTRACTION_MAX_PAGES,
  EXTRACTION_PAGE_CHAR_LIMIT,
  EXTRACTION_PROMPT_VERSION,
  EXTRACTION_RULES_VERSION,
  type ExtractionPage,
} from "./extraction.ts";

/**
 * Rough Flash-class price assumption in USD per 1M tokens, used only to show
 * a pre-run estimate and enforce a budget guard. Token counts reported by the
 * model give an estimated cost, never a settled invoice.
 */
export const EXTRACTION_PRICE_ASSUMPTION = { in: 0.03, out: 0.1 } as const;
export const DEFAULT_BUDGET_USD = 0.05;
/** Must match the server default in the extraction route. */
export const DEFAULT_EXTRACTION_MODEL = "Qwen3.8-Flash";
/** The system prompt is roughly 900 tokens; output averages ~700 per page. */
export const ESTIMATE_PROMPT_OVERHEAD_TOKENS = 900;
export const ESTIMATE_OUTPUT_TOKENS_PER_PAGE = 700;
export const ESTIMATE_CHARS_PER_TOKEN = 3.5;

export type TokenUsage = { prompt: number; completion: number };

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Mirrors the server-side trimming so the UI can warn about truncation. */
export function fitPagesToLimits(pages: ExtractionPage[]): {
  pages: ExtractionPage[];
  truncated: number[];
  dropped: number[];
} {
  let budget = EXTRACTION_MAX_CHARS;
  const fitted: ExtractionPage[] = [];
  const truncated: number[] = [];
  for (const page of pages.slice(0, EXTRACTION_MAX_PAGES)) {
    const allowance = Math.max(0, Math.min(EXTRACTION_PAGE_CHAR_LIMIT, budget));
    const text = page.text.slice(0, allowance);
    if (text.length < page.text.length) truncated.push(page.number);
    budget -= text.length;
    fitted.push({ number: page.number, text });
  }
  return {
    pages: fitted,
    truncated,
    dropped: pages.slice(EXTRACTION_MAX_PAGES).map((page) => page.number),
  };
}

/**
 * Cache identity: page content hash, model, prompt version, rules version and
 * workspace schema version. A change in any of them is a different cache entry.
 */
export function extractionCacheKey(input: {
  pageHash: string;
  model: string;
  promptVersion?: string;
  rulesVersion?: string;
  schemaVersion?: string;
}): string {
  return [
    input.schemaVersion ?? SCHEMA_VERSION,
    input.model,
    input.promptVersion ?? EXTRACTION_PROMPT_VERSION,
    input.rulesVersion ?? EXTRACTION_RULES_VERSION,
    input.pageHash,
  ].join("|");
}

export function estimatePageTokens(chars: number): TokenUsage {
  return {
    prompt: Math.ceil(chars / ESTIMATE_CHARS_PER_TOKEN) + ESTIMATE_PROMPT_OVERHEAD_TOKENS,
    completion: ESTIMATE_OUTPUT_TOKENS_PER_PAGE,
  };
}

export function estimateCostUsd(tokens: TokenUsage): number {
  return (
    (tokens.prompt * EXTRACTION_PRICE_ASSUMPTION.in +
      tokens.completion * EXTRACTION_PRICE_ASSUMPTION.out) /
    1_000_000
  );
}

export function estimateBatch(charsPerPage: number[]): {
  tokens: TokenUsage;
  costUsd: number;
  calls: number;
} {
  const tokens = charsPerPage.reduce<TokenUsage>(
    (sum, chars) => {
      const next = estimatePageTokens(chars);
      return { prompt: sum.prompt + next.prompt, completion: sum.completion + next.completion };
    },
    { prompt: 0, completion: 0 },
  );
  return { tokens, costUsd: estimateCostUsd(tokens), calls: charsPerPage.length };
}

export function budgetAllows(budgetUsd: number, spentUsd: number, nextCostUsd: number): boolean {
  return spentUsd + nextCostUsd <= budgetUsd + 1e-12;
}

export type ExtractionFailureKind =
  | "AUTH"
  | "RATE_LIMIT"
  | "TIMEOUT"
  | "NO_CREDIT"
  | "SERVER"
  | "BAD_OUTPUT"
  | "UNKNOWN";

/**
 * Classify a failed extraction call so the batch runner can stop on
 * conditions that will not fix themselves (bad key, quota, timeout, credit).
 */
export function classifyExtractionFailure(input: {
  httpStatus?: number;
  upstreamStatus?: number;
  error?: string;
  timedOut?: boolean;
}): { kind: ExtractionFailureKind; stop: boolean; message: string } {
  const error = (input.error ?? "").toLowerCase();
  const status = input.upstreamStatus || input.httpStatus || 0;
  if (input.timedOut)
    return {
      kind: "TIMEOUT",
      stop: true,
      message: "The model service timed out. Check the connection, then retry the failed pages.",
    };
  if (
    status === 402 ||
    /insufficient|no credit|out of credit|balance|quota exceeded|欠费|余额/.test(error)
  )
    return {
      kind: "NO_CREDIT",
      stop: true,
      message: "The model account has no remaining credit. Top up, then retry the failed pages.",
    };
  if (status === 429 || /rate limit|too many requests/.test(error))
    return {
      kind: "RATE_LIMIT",
      stop: true,
      message: "Rate limited or out of quota. Wait before retrying; the run was stopped.",
    };
  if (status === 401 || status === 403 || /cannot call|invalid api key|unauthor/.test(error))
    return {
      kind: "AUTH",
      stop: true,
      message: "The model service rejected the credentials or model access. Check the server key and model, then retry.",
    };
  if (status === 502 || status === 503 || status === 504 || status >= 500)
    return {
      kind: "SERVER",
      stop: true,
      message: "The model service is temporarily unavailable. The run was stopped; retry the failed pages later.",
    };
  return { kind: "UNKNOWN", stop: false, message: input.error || "The model could not extract this page." };
}
