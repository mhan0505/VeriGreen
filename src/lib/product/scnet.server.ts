import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_EXTRACTION_MODEL } from "./pipeline.ts";

/**
 * Server-only SCNet MaaS configuration. The API key lives in the server
 * process (env var, or `.grok/scnet.local.json` for local development) and is
 * never returned to the browser, so nothing in the client bundle can leak it.
 */
export type ScnetConfig = { apiKey: string; baseUrl: string; model: string };

export function scnetConfig(): ScnetConfig {
  let local: Partial<ScnetConfig> = {};
  try {
    local = JSON.parse(readFileSync(join(process.cwd(), ".grok", "scnet.local.json"), "utf8"));
  } catch {
    local = {};
  }
  return {
    apiKey: process.env.SCNET_API_KEY || local.apiKey || "",
    baseUrl: (process.env.SCNET_BASE_URL || local.baseUrl || "https://api.scnet.ai/api/llm/v1").replace(
      /\/+$/,
      "",
    ),
    model: process.env.SCNET_EXTRACT_MODEL || DEFAULT_EXTRACTION_MODEL,
  };
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
