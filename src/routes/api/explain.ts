import { createFileRoute } from "@tanstack/react-router";
import {
  EXPLAIN_MAX_QUESTION,
  EXPLAIN_MAX_SELECTION,
  EXPLAIN_MAX_TOKENS,
  EXPLAIN_PROMPT_VERSION,
  buildExplainMessages,
  checkExplainScope,
  explainCacheKey,
  explainRequestSchema,
  normalizeExplainInput,
  parseExplainResponse,
  refusalMessage,
  validateExplainAnswer,
  type ExplainLocale,
} from "@/lib/product/explain";
import { GLOSSARY } from "@/lib/product/glossary";
import { json, scnetConfig } from "@/lib/product/scnet.server";

/**
 * Scoped passage helper endpoint. One bounded model call per distinct
 * passage+question, never invoked for questions the deterministic gate
 * refuses. Public deployments without SCNET_API_KEY report configured:false
 * and the browser falls back to the static glossary.
 */

type ExplainResult = {
  inScope: boolean;
  answer: string;
  source: "model" | "gate";
  reason?: string;
  model: string | null;
  usage: { prompt: number; completion: number };
  cached: boolean;
  ms: number;
  promptVersion: string;
};

const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX_ENTRIES = 200;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_CALLS = 24;

const cache = new Map<string, { at: number; result: ExplainResult }>();
const rateHits = new Map<string, number[]>();

function clientId(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "local";
}

/** Counts only requests that would reach the model; cache hits are free. */
function rateLimited(id: string, now: number): boolean {
  const recent = (rateHits.get(id) ?? []).filter((at) => now - at < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_CALLS) {
    rateHits.set(id, recent);
    return true;
  }
  recent.push(now);
  rateHits.set(id, recent);
  return false;
}

function readCache(key: string, now: number): ExplainResult | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (now - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  // Re-insert so the oldest entry is the least recently used one.
  cache.delete(key);
  cache.set(key, hit);
  return hit.result;
}

function writeCache(key: string, result: ExplainResult, now: number) {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: now, result });
}

function explainModel(fallback: string): string {
  return process.env.SCNET_EXPLAIN_MODEL || fallback;
}

export const Route = createFileRoute("/api/explain")({
  server: {
    handlers: {
      // Reports availability so the UI can say "Glossary only" honestly
      // before the visitor types anything.
      GET: async () => {
        const config = scnetConfig();
        return json({
          configured: Boolean(config.apiKey),
          model: explainModel(config.model),
          promptVersion: EXPLAIN_PROMPT_VERSION,
          maxSelectionChars: EXPLAIN_MAX_SELECTION,
          maxQuestionChars: EXPLAIN_MAX_QUESTION,
          glossaryEntries: GLOSSARY.length,
        });
      },

      POST: async ({ request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json({ error: "INVALID_REQUEST", message: "The explanation request was not valid." }, 400);
        }
        const parsed = explainRequestSchema.safeParse(body);
        if (!parsed.success) {
          return json(
            {
              error: "INVALID_REQUEST",
              message:
                "Select a passage (8 to 1,200 characters) and keep the question under 160 characters.",
            },
            400,
          );
        }
        const input = normalizeExplainInput(parsed.data);
        const locale: ExplainLocale = input.locale;
        const now = Date.now();

        // 1. Deterministic gate: off-topic, unsafe, advice or over-long
        //    questions never reach the model and cost zero tokens.
        const gate = checkExplainScope(input);
        if (!gate.ok) {
          const result: ExplainResult = {
            inScope: false,
            answer: refusalMessage(locale, gate.reason),
            source: "gate",
            reason: gate.reason,
            model: null,
            usage: { prompt: 0, completion: 0 },
            cached: false,
            ms: 0,
            promptVersion: EXPLAIN_PROMPT_VERSION,
          };
          return json(result);
        }

        const config = scnetConfig();
        if (!config.apiKey) {
          return json(
            {
              error: "NOT_CONFIGURED",
              message:
                "Live AI explanation is not configured on this server. The green-bond glossary still works with zero model calls.",
            },
            503,
          );
        }

        const key = explainCacheKey(input);
        const hit = readCache(key, now);
        if (hit) return json({ ...hit, cached: true });

        if (rateLimited(clientId(request), now)) {
          return json(
            {
              error: "RATE_LIMITED",
              message: "Too many explanation requests from this browser session. Wait a few minutes and try again.",
            },
            429,
          );
        }

        const model = explainModel(config.model);
        const startedAt = Date.now();
        let upstream: Response;
        try {
          upstream = await fetch(`${config.baseUrl}/chat/completions`, {
            method: "POST",
            headers: {
              authorization: `Bearer ${config.apiKey}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              model,
              messages: buildExplainMessages(input),
              temperature: 0,
              ...(/^Qwen/i.test(model) ? { enable_thinking: false } : {}),
              max_tokens: EXPLAIN_MAX_TOKENS,
            }),
            signal: AbortSignal.timeout(25_000),
          });
        } catch (reason) {
          const timedOut = reason instanceof Error && reason.name === "TimeoutError";
          return json(
            {
              error: timedOut ? "TIMEOUT" : "UPSTREAM_UNREACHABLE",
              message: timedOut
                ? "The explanation service timed out. Nothing in the workspace was changed."
                : "The explanation service could not be reached. Nothing in the workspace was changed.",
            },
            504,
          );
        }

        if (!upstream.ok) {
          const hint =
            upstream.status === 401 || upstream.status === 403
              ? `The server's model account cannot call ${model}.`
              : upstream.status === 402
                ? "The model account has no remaining credit."
                : upstream.status === 429
                  ? "The model service is rate limited or out of quota. Try again later."
                  : "The model service rejected the explanation request.";
          return json({ error: "UPSTREAM_ERROR", status: upstream.status, message: hint }, 502);
        }

        const payload = (await upstream.json().catch(() => null)) as {
          choices?: { message?: { content?: string } }[];
          usage?: Record<string, number>;
          model?: string;
        } | null;
        const usage = {
          prompt: payload?.usage?.prompt_tokens ?? 0,
          completion: payload?.usage?.completion_tokens ?? 0,
        };
        const resolvedModel = payload?.model ?? model;
        const ms = Date.now() - startedAt;
        const content = payload?.choices?.[0]?.message?.content ?? "";
        const answer = parseExplainResponse(content);
        if (!answer) {
          return json(
            {
              error: "BAD_OUTPUT",
              message: refusalMessage(locale, "REJECTED_OUTPUT"),
              model: resolvedModel,
              usage,
            },
            502,
          );
        }

        const verdict = validateExplainAnswer(answer, locale);
        if (!verdict.ok && verdict.reason === "REJECTED_OUTPUT") {
          // Not cached: a later attempt may produce a valid answer.
          return json({
            inScope: false,
            answer: refusalMessage(locale, "REJECTED_OUTPUT"),
            source: "model",
            reason: "REJECTED_OUTPUT",
            model: resolvedModel,
            usage,
            cached: false,
            ms,
            promptVersion: EXPLAIN_PROMPT_VERSION,
          } satisfies ExplainResult);
        }

        const result: ExplainResult = verdict.ok
          ? {
              inScope: true,
              answer: verdict.answer,
              source: "model",
              model: resolvedModel,
              usage,
              cached: false,
              ms,
              promptVersion: EXPLAIN_PROMPT_VERSION,
            }
          : {
              inScope: false,
              answer: refusalMessage(locale, "MODEL_OUT_OF_SCOPE"),
              source: "model",
              reason: "MODEL_OUT_OF_SCOPE",
              model: resolvedModel,
              usage,
              cached: false,
              ms,
              promptVersion: EXPLAIN_PROMPT_VERSION,
            };
        writeCache(key, result, now);
        // Log usage metadata only: never the passage, question or answer text.
        console.info(
          `[explain] model=${resolvedModel} prompt=${usage.prompt} completion=${usage.completion} inScope=${result.inScope}${result.reason ? ` reason=${result.reason}` : ""} ms=${ms} cached=false`,
        );
        return json(result);
      },
    },
  },
});
