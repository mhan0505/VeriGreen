import { createFileRoute } from "@tanstack/react-router";
import { SCHEMA_VERSION } from "@/lib/product/contracts";
import {
  REPORT_PROMPT_VERSION,
  buildReportMessages,
  reportRequestSchema,
  validateReportOutput,
} from "@/lib/product/report";
import { json, scnetConfig } from "@/lib/product/scnet.server";
import { sanitizeUpstreamDetail } from "@/lib/product/api-errors";
import { checkGlobalBudget, guardRequest, rateLimitResponse } from "@/lib/product/server-guard";

/**
 * Server-only report generation. The model writes Markdown from the supplied
 * findings and evidence only; the output is checked for citations and
 * prohibited conclusions before it is returned. HTTP 200 is not trusted.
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
          return json({ error: "Select at least one finding to generate a report." }, 422);
        }
        const decision = guardRequest(request, "report");
        if (!decision.allowed)
          return rateLimitResponse(decision, "Too many report requests. Wait a few minutes and try again.");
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
              messages: buildReportMessages(parsed),
              temperature: 0,
              ...(/^Qwen/i.test(model) ? { enable_thinking: false } : {}),
              max_tokens: 6_000,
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
        let markdown = (payload?.choices?.[0]?.message?.content ?? "").trim();
        let check = validateReportOutput(markdown, parsed.findings, parsed.analysis);
        let usage = {
          prompt: payload?.usage?.prompt_tokens ?? 0,
          completion: payload?.usage?.completion_tokens ?? 0,
        };
        // One bounded repair round: the validator names what it rejected (a
        // citation-less figure, an unsupplied source, a prohibited conclusion),
        // and the model is asked to rewrite without adding new facts. A second
        // failure is still rejected — the gate never loosens.
        if (!check.ok) {
          try {
            const repair = await fetch(`${config.baseUrl}/chat/completions`, {
              method: "POST",
              headers: {
                authorization: `Bearer ${config.apiKey}`,
                "content-type": "application/json",
              },
              body: JSON.stringify({
                model,
                messages: [
                  ...buildReportMessages(parsed),
                  { role: "assistant", content: markdown },
                  {
                    role: "user",
                    content:
                      `The report was rejected by the output check: ${check.problem}\n` +
                      "Rewrite the whole report so every figure is either removed or carries its [Doc: title, p.N] citation from the supplied evidence, every supplied fact stays exactly as given, and no new facts or conclusions are added. " +
                      "Do not use bold run-in headings or standalone sentence fragments (such as '(Applies to Findings 5-10)' or 'Do not treat this as a separately verified 2023-only certificate.'). " +
                      "Put every figure in a sentence that ends with its [Doc: title, p.N] citation, and keep any note about a limitation inside the '## Limitations' section without repeating a figure.",
                  },
                ],
                temperature: 0,
                ...(/^Qwen/i.test(model) ? { enable_thinking: false } : {}),
                max_tokens: 6_000,
              }),
              signal: AbortSignal.timeout(120_000),
            });
            if (repair.ok) {
              const second = (await repair.json().catch(() => null)) as typeof payload;
              const retried = (second?.choices?.[0]?.message?.content ?? "").trim();
              const retriedCheck = validateReportOutput(retried, parsed.findings, parsed.analysis);
              if (retriedCheck.ok) {
                markdown = retried;
                check = retriedCheck;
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
        if (!check.ok) {
          return json(
            {
              error: `The generated report was rejected: ${check.problem}`,
              model: payload?.model ?? model,
            },
            502,
          );
        }
        return json({
          model: payload?.model ?? model,
          markdown,
          usage,
          ms: Date.now() - startedAt,
          promptVersion: REPORT_PROMPT_VERSION,
          schemaVersion: SCHEMA_VERSION,
        });
      },
    },
  },
});
