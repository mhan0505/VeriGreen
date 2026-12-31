import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { DEFAULT_EXTRACTION_MODEL } from "@/lib/product/pipeline";
import { json, scnetConfig } from "@/lib/product/scnet.server";
import { checkGlobalBudget, guardRequest, rateLimitResponse } from "@/lib/product/server-guard";

const requestSchema = z.object({
  objective: z.string().trim().min(8).max(500),
  inventory: z.object({ documents: z.number().int().nonnegative(), claims: z.number().int().nonnegative(), evidence: z.number().int().nonnegative() }),
  replayDate: z.iso.date().nullable(),
});

const planSchema = z.object({
  summary: z.string().min(1).max(400),
  steps: z.array(z.object({
    tool: z.enum(["source_inventory", "evidence_check", "temporal_compare", "human_handoff"]),
    reason: z.string().min(1).max(240),
  })).min(1).max(4),
});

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
          input = requestSchema.parse(await request.json());
        } catch {
          return json({ error: "The agent planning request was not valid." }, 400);
        }
        const decision = guardRequest(request, "agent-plan");
        if (!decision.allowed)
          return rateLimitResponse(decision, "Too many agent planning requests. Wait a few minutes and try again.");
        const budget = checkGlobalBudget(Date.now());
        if (!budget.allowed)
          return rateLimitResponse(budget, "The daily model call budget for this deployment is exhausted. Try again tomorrow.");

        const tools = [
          "source_inventory: inspect counts and metadata already in the workspace",
          "evidence_check: compare recorded values, units, periods and scopes against cited page text",
          "temporal_compare: run the validated graph provider for the selected replay date",
          "human_handoff: route uncertain findings to a human; never make the review decision",
        ];
        const model = process.env.SCNET_AGENT_MODEL || config.model || DEFAULT_EXTRACTION_MODEL;
        let upstream: Response;
        try {
          upstream = await fetch(`${config.baseUrl}/chat/completions`, {
            method: "POST",
            headers: { authorization: `Bearer ${config.apiKey}`, "content-type": "application/json" },
            body: JSON.stringify({
              model,
              temperature: 0,
              max_tokens: 900,
              ...(/^Qwen/i.test(model) ? { enable_thinking: false } : {}),
              messages: [
                { role: "system", content: "You are VeriGreen's monitoring agent planner. Return JSON only: {summary:string,steps:[{tool:string,reason:string}]}. Choose an ordered subset of the supplied tools. Include source_inventory and evidence_check when records exist; include temporal_compare only when claims exist; always finish with human_handoff when any result may need a decision. Never invent findings, claim continuous monitoring, or decide a human review. Keep reasons concise." },
                { role: "user", content: JSON.stringify({ objective: input.objective, workspaceCounts: input.inventory, replayDate: input.replayDate, availableTools: tools }) },
              ],
            }),
            signal: AbortSignal.timeout(30_000),
          });
        } catch {
          return json({ error: "The agent model could not be reached. No review cycle was started." }, 504);
        }
        if (!upstream.ok) return json({ error: `The agent model returned HTTP ${upstream.status}. No review cycle was started.` }, 502);

        const payload = await upstream.json().catch(() => null) as { choices?: { message?: { content?: string } }[] } | null;
        const content = payload?.choices?.[0]?.message?.content?.trim() ?? "";
        const start = content.indexOf("{");
        const end = content.lastIndexOf("}");
        if (start < 0 || end <= start) return json({ error: "The agent returned no valid plan. No review cycle was started." }, 502);
        let raw: unknown;
        try { raw = JSON.parse(content.slice(start, end + 1)); } catch { return json({ error: "The agent plan was not valid JSON. No review cycle was started." }, 502); }
        const checked = planSchema.safeParse(raw);
        if (!checked.success) return json({ error: "The agent plan did not match the available tools. No review cycle was started." }, 502);
        const uniqueSteps = checked.data.steps.filter((step, index, all) => all.findIndex((candidate) => candidate.tool === step.tool) === index);
        // Keep the cycle contract deterministic even if the planner omits a tool:
        // temporal comparison is required when claims exist, and never runs on a
        // workspace with no source-backed claims.
        const ordered = uniqueSteps.filter((step) => step.tool !== "human_handoff" && (step.tool !== "temporal_compare" || input.inventory.claims > 0));
        if (input.inventory.claims > 0 && !ordered.some((step) => step.tool === "temporal_compare")) {
          ordered.push({
            tool: "temporal_compare" as const,
            reason: "Claims exist in this workspace, so the validated graph comparison runs before human review.",
          });
        }
        const handoff = uniqueSteps.find((step) => step.tool === "human_handoff") ?? {
          tool: "human_handoff" as const,
          reason: "Present any uncertain result for human review; do not decide it automatically.",
        };
        return json({ ...checked.data, steps: [...ordered, handoff], model });
      },
    },
  },
});
