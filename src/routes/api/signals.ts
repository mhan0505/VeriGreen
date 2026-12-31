import { createFileRoute } from "@tanstack/react-router";
import { HKMA_ENDPOINT, parseReleases } from "@/lib/product/signals";

// A fixed public request. Never forward visitor credentials, holdings or search terms.
async function releases() {
  const response = await fetch(HKMA_ENDPOINT, {
    signal: AbortSignal.timeout(9000), redirect: "error", headers: { Accept: "application/json" },
  });
  if (!response.ok) throw Error("HKMA unavailable");
  return parseReleases(await response.json());
}
let pending: ReturnType<typeof releases> | undefined;
let cached: { until: number; data: Awaited<ReturnType<typeof releases>> } | undefined;

export const Route = createFileRoute("/api/signals")({
  server: { handlers: {
    GET: async () => {
      try {
        if (!cached || cached.until <= Date.now()) {
          pending ??= releases().finally(() => { pending = undefined; });
          const data = await pending;
          cached = { data, until: Date.now() + 300_000 };
        }
        return Response.json(cached.data, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
      } catch {
        return Response.json({ error: "HKMA_UNAVAILABLE" }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
    },
  } },
});
