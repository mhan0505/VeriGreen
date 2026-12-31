import { createFileRoute } from "@tanstack/react-router";
import {
  EXTRACTION_PROMPT_VERSION,
  EXTRACTION_RULES_VERSION,
  buildExtractionMessages,
  extractionRequestSchema,
  parseExtractionResponse,
  validateExtractedClaims,
} from "@/lib/product/extraction";
import { SCHEMA_VERSION } from "@/lib/product/contracts";
import { fitPagesToLimits } from "@/lib/product/pipeline";
import { json, scnetConfig } from "@/lib/product/scnet.server";
import { sanitizeUpstreamDetail } from "@/lib/product/api-errors";
import { checkGlobalBudget, guardRequest, rateLimitResponse } from "@/lib/product/server-guard";

// Qwen3.8-Flash with thinking disabled was the reliable option on 2026-12-21:
// 3.7 s / 349 completion tokens on the AAHK annual report p.6, versus 79 s /
// 7.5k tokens with thinking on. DeepSeek-V4-Pro spent its whole budget on
// reasoning and returned empty content on the same table-heavy page.

export const Route = createFileRoute("/api/extract")({
  server: {
    handlers: {
      // Reports which model/versions the server will use so the UI can show
      // the estimate and cache identity before any paid call is made.
      GET: async () => {
        const config = scnetConfig();
        return json({
          configured: Boolean(config.apiKey),
          model: config.model,
          promptVersion: EXTRACTION_PROMPT_VERSION,
          rulesVersion: EXTRACTION_RULES_VERSION,
          schemaVersion: SCHEMA_VERSION,
        });
      },
      POST: async ({ request }) => {
        const config = scnetConfig();
        if (!config.apiKey) {
          return json(
            {
              error:
                "No SCNet key on the server. Set SCNET_API_KEY (deploy) or .grok/scnet.local.json (local).",
            },
            503,
          );
        }

        let parsed;
        try {
          parsed = extractionRequestSchema.parse(await request.json());
        } catch {
          return json({ error: "The extraction request was not valid." }, 400);
        }

        // Rate and budget guards run before any upstream call. The server
        // pins the model; a client-supplied `model` is ignored.
        const decision = guardRequest(request, "extract");
        if (!decision.allowed)
          return rateLimitResponse(decision, "Too many extraction requests. Wait a few minutes and try again.");
        const budget = checkGlobalBudget(Date.now());
        if (!budget.allowed)
          return rateLimitResponse(budget, "The daily model call budget for this deployment is exhausted. Try again tomorrow.");

        // Keep the prompt bounded: six pages, 6k characters each, 20k total.
        const { pages } = fitPagesToLimits(parsed.document.pages);
        if (!pages.some((page) => page.text.trim())) {
          return json({ error: "These pages have no text to extract from. Run OCR first." }, 422);
        }

        const model = config.model;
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
              messages: buildExtractionMessages({ ...parsed, document: { ...parsed.document, pages } }),
              temperature: 0,
              // Reasoning models spend tokens before emitting content; a low cap
              // returns an empty message with finish_reason "length". Qwen
              // honours enable_thinking; leaving it on cost ~75 s and ~20x the
              // tokens for the same extraction.
              ...(/^Qwen/i.test(model) ? { enable_thinking: false } : {}),
              max_tokens: 4_000,
            }),
            signal: AbortSignal.timeout(120_000),
          });
        } catch (reason) {
          const timedOut = reason instanceof Error && reason.name === "TimeoutError";
          return json(
            {
              error: timedOut
                ? "The model service timed out after 120 seconds."
                : "Could not reach the model service. Try again shortly.",
              timedOut,
            },
            504,
          );
        }

        if (!upstream.ok) {
          // 401 on a single model means "this account cannot call it", not "bad key".
          const hint =
            upstream.status === 401
              ? `The account cannot call the configured model ${model}.`
              : upstream.status === 402
                ? "The model account has no remaining credit. Top up before retrying."
                : upstream.status === 429
                  ? "Rate limited or out of quota. Stop and check usage before retrying."
                  : "The model service rejected the request.";
          const detail = sanitizeUpstreamDetail(await upstream.text().catch(() => ""));
          return json({ error: hint, status: upstream.status, ...(detail ? { detail } : {}) }, 502);
        }

        const payload = (await upstream.json().catch(() => null)) as {
          choices?: { message?: { content?: string }; finish_reason?: string }[];
          usage?: Record<string, number>;
          model?: string;
        } | null;
        const content = payload?.choices?.[0]?.message?.content ?? "";
        const { items, problem } = parseExtractionResponse(content);
        if (problem) {
          const finish = payload?.choices?.[0]?.finish_reason;
          const reasoning = payload?.usage?.reasoning_tokens;
          return json(
            {
              error:
                finish === "length"
                  ? "The model used its whole budget on reasoning and returned no JSON. Try a shorter page or a different model."
                  : problem,
              model: payload?.model ?? model,
              finish,
              reasoningTokens: reasoning,
              // Do not echo raw model output: it can contain page text or a
              // fabricated verdict. The finish reason is enough for the UI.
            },
            502,
          );
        }

        const { accepted, rejected } = validateExtractedClaims({
          pages,
          items,
          allowBondScope: parsed.bonds.length > 0,
        });

        const counts: Partial<Record<string, number>> = {};
        for (const item of rejected) counts[item.code] = (counts[item.code] ?? 0) + 1;

        return json({
          model: payload?.model ?? model,
          ms: Date.now() - startedAt,
          usage: payload?.usage ?? {},
          accepted,
          rejected: rejected.slice(0, 20),
          rejectedByCode: counts,
          pagesSent: pages.map((page) => page.number),
          promptVersion: EXTRACTION_PROMPT_VERSION,
          rulesVersion: EXTRACTION_RULES_VERSION,
          schemaVersion: SCHEMA_VERSION,
        });
      },
    },
  },
});
