import { HKMA_ENDPOINT, parseReleases } from "./signals.ts";

// Only this fixed public URL is fetched. A cache hit reuses the source timestamp.
async function releases() {
  const response = await fetch(HKMA_ENDPOINT, {
    signal: AbortSignal.timeout(9000),
    redirect: "error",
    credentials: "omit",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw Error("HKMA unavailable");
  const payload = await response.json();
  const retrievedAt = new Date().toISOString();
  return { ...parseReleases(payload), retrievedAt };
}

let pending: ReturnType<typeof releases> | undefined;
let cached: { until: number; data: Awaited<ReturnType<typeof releases>> } | undefined;

export async function signalsResponse() {
  try {
    if (!cached || cached.until <= Date.now()) {
      pending ??= releases().finally(() => {
        pending = undefined;
      });
      const data = await pending;
      cached = { data, until: Date.now() + 300_000 };
    }
    return Response.json(cached.data, {
      headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
    });
  } catch {
    return Response.json(
      { error: "HKMA_UNAVAILABLE" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
