import type { AnalysisProvider } from "./contracts.ts";
import { validateAnalysisResult } from "./analysis.ts";
import { serviceFetch } from "./service-status.ts";

export function fileProvider(url: string): AnalysisProvider {
  return {
    name: "file",
    async analyze(request, signal) {
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(`The approved analysis replay file could not be read (HTTP ${response.status}).`);
      return validateAnalysisResult(await response.json(), request.workspace);
    },
  };
}

export function httpProvider(base: string): AnalysisProvider {
  return {
    name: "http",
    async analyze(request, signal) {
      const response = await serviceFetch(`${base.replace(/\/$/, "")}/analyze`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
        signal,
      });
      if (!response.ok) throw new Error(`The graph service returned HTTP ${response.status}.`);
      return validateAnalysisResult(await response.json(), request.workspace);
    },
  };
}
