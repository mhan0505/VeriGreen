import { createFileRoute } from "@tanstack/react-router";
import { agentRequest, parsePlannerOutput, plannerMessages } from "@/lib/product/agent-plan";
import { DEFAULT_EXTRACTION_MODEL } from "@/lib/product/pipeline";
import { json, scnetConfig } from "@/lib/product/scnet.server";
import { checkGlobalBudget, guardRequest, rateLimitResponse } from "@/lib/product/server-guard";

export const Route = createFileRoute("/api/agent-plan")({
  server: {
    handlers: {
      GET: async () => {
        const config = scnetConfig();
        return json({ configured: Boolean(config.apiKey), model: process.env.SCNET_AGENT_MODEL || config.model });
      },
      POST: async ({ request }) => {
        const config = scnetConfig();
        if (!config.apiKey) return json({ error: "Agent planning is not configured on this server." }, 503);

        let input;
        try {
          input = agentRequest.parse(await request.json());
        } catch {
          return json({ error: "The agent planning request was not valid." }, 400);
        }
        const decision = guardRequest(request, "agent-plan");
        if (!decision.allowed)
          return rateLimitResponse(decision, "Too many agent planning requests. Wait a few minutes and try again.");
        const budget = checkGlobalBudget(Date.now());
        if (!budget.allowed)
          return rateLimitResponse(budget, "The daily model call budget for this deployment is exhausted. Try again tomorrow.");

        const model = process.env.SCNET_AGENT_MODEL || config.model || DEFAULT_EXTRACTION_MODEL;
        try {
          const upstream = await fetch(`${config.baseUrl}/chat/completions`, {
            method: "POST",
            headers: { authorization: `Bearer ${config.apiKey}`, "content-type": "application/json" },
            body: JSON.stringify({
              model,
              temperature: 0,
              max_tokens: input.observations ? 96 : 600,
              ...(/^Qwen/i.test(model) ? { enable_thinking: false } : {}),
              messages: plannerMessages(input),
            }),
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(input.observations ? 12_000 : 30_000)]),
          });
          if (!upstream.ok) return json({ error: `The agent model returned HTTP ${upstream.status}.` }, 502);
          const payload = await upstream.json() as { choices?: { message?: { content?: unknown } }[] };
          const plan = parsePlannerOutput(input, payload?.choices?.[0]?.message?.content);
          if (!plan) return json({ error: "Invalid, repeated or unavailable planner action." }, 422);
          return json({ ...plan, model });
        } catch {
          return json({ error: "The agent model did not return a usable response in time." }, 504);
        }
      },
    },
  },
});
