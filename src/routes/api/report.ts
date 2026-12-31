import { createFileRoute } from "@tanstack/react-router";
import { SCHEMA_VERSION } from "@/lib/product/contracts";
import {
  REPORT_GENERATION_VERSION,
  reportRequestSchema,
} from "@/lib/product/report";
import { assembleReport, reportPassages, validateReportDraft } from "@/lib/product/report-audit";
import { selectedDraft, selectionMessages } from "@/lib/product/report-selection";
import { reportText } from "@/lib/product/report-locales";
import { json, scnetConfig } from "@/lib/product/scnet.server";
import { sanitizeUpstreamDetail } from "@/lib/product/api-errors";
import { checkGlobalBudget, guardRequest, rateLimitResponse } from "@/lib/product/server-guard";

/**
 * SCNet ranks source excerpts by opaque ID. The application supplies the actual
 * source wording, citations and local decision log. HTTP 200 is not trusted.
 */
export const Route = createFileRoute("/api/report")({
  server: {
    handlers: {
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
          parsed = reportRequestSchema.parse(await request.json());
        } catch {
          return json({ error: "The report request was not valid." }, 400);
        }
        if (!parsed.findings.length) {
          return json({ error: reportText[parsed.locale ?? "en"].select }, 422);
        }
        const decision = guardRequest(request, "report");
        if (!decision.allowed)
          return rateLimitResponse(decision, "Too many report requests. Wait a few minutes and try again.");
        const passages = reportPassages(parsed);
        if (!passages.length) return json({ error: reportText[parsed.locale ?? "en"].noPassages }, 422);
        const budget = checkGlobalBudget(Date.now());
        if (!budget.allowed)
          return rateLimitResponse(budget, "The daily model call budget for this deployment is exhausted. Try again tomorrow.");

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
              messages: selectionMessages(passages),
              temperature: 0,
              ...(/^Qwen/i.test(model) ? { enable_thinking: false } : {}),
              max_tokens: 160,
            }),
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(120_000)]),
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
          const hint =
            upstream.status === 401
              ? `The account cannot call ${model}. Pick another model id.`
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
        const draft = (response: typeof payload, repair = false) => {
          const choice = response?.choices?.[0];
          const text = choice?.message?.content;
          return typeof text === "string" && (!choice?.finish_reason || choice.finish_reason === "stop")
            ? selectedDraft(text.trim(), passages, repair) : null;
        };
        let markdown = draft(payload);
        let usage = {
          prompt: payload?.usage?.prompt_tokens ?? 0,
          completion: payload?.usage?.completion_tokens ?? 0,
        };
        // One budgeted retry with a single-choice schema. Never echo rejected
        // model text or private request details in the repair prompt.
        if (!markdown || !validateReportDraft(markdown, parsed).ok) {
          markdown = null;
          const retryBudget = checkGlobalBudget(Date.now());
          if (!retryBudget.allowed)
            return rateLimitResponse(retryBudget, "The daily model call budget for this deployment is exhausted. Try again tomorrow.");
          try {
            const repair = await fetch(`${config.baseUrl}/chat/completions`, {
              method: "POST",
              headers: {
                authorization: `Bearer ${config.apiKey}`,
                "content-type": "application/json",
              },
              body: JSON.stringify({
                model,
                messages: selectionMessages(passages, true),
                temperature: 0,
                ...(/^Qwen/i.test(model) ? { enable_thinking: false } : {}),
                max_tokens: 160,
              }),
              signal: AbortSignal.any([request.signal, AbortSignal.timeout(120_000)]),
            });
            if (repair.ok) {
              const second = (await repair.json().catch(() => null)) as typeof payload;
              const retried = draft(second, true);
              if (retried && validateReportDraft(retried, parsed).ok) {
                markdown = retried;
                usage = {
                  prompt: (second?.usage?.prompt_tokens ?? 0) + usage.prompt,
                  completion: (second?.usage?.completion_tokens ?? 0) + usage.completion,
                };
              }
            }
          } catch {
            // The first rejection below is still returned.
          }
        }
        if (!markdown) {
          return json(
            {
              error: reportText[parsed.locale ?? "en"].rejected,
              model: payload?.model ?? model,
            },
            502,
          );
        }
        return json({
          model: payload?.model ?? model,
          markdown: assembleReport(parsed, markdown),
          usage,
          ms: Date.now() - startedAt,
          promptVersion: REPORT_GENERATION_VERSION,
          schemaVersion: SCHEMA_VERSION,
        });
      },
    },
  },
});
