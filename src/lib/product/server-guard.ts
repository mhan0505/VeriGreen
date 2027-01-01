/**
 * Shared in-process guards for the model-backed API routes.
 *
 * Serverless instances do not share memory, so these limits bound a single
 * warm instance rather than the whole fleet. They stop accidental runaway
 * loops and casual abuse; they are not a billing-grade quota. For a hard
 * cluster-wide cap, move the counters to a shared store (KV/Redis/DB).
 */

export type GuardRoute = "extract" | "report" | "agent-plan" | "explain";

export type RouteLimit = {
  /** Sliding window length in milliseconds. */
  windowMs: number;
  /** Maximum upstream-bound requests per window per client. */
  maxCalls: number;
  /** Maximum upstream-bound requests per calendar day (UTC) for this route. */
  dailyCalls: number;
};

/**
 * Defaults are deliberately generous enough to browse the demo but small
 * enough to cap a runaway client. Explain keeps its original 24/10 min shape
 * and adds a daily cap.
 */
export const ROUTE_LIMITS: Record<GuardRoute, RouteLimit> = {
  extract: { windowMs: 10 * 60 * 1000, maxCalls: 30, dailyCalls: 240 },
  report: { windowMs: 10 * 60 * 1000, maxCalls: 12, dailyCalls: 60 },
  "agent-plan": { windowMs: 10 * 60 * 1000, maxCalls: 20, dailyCalls: 120 },
  explain: { windowMs: 10 * 60 * 1000, maxCalls: 24, dailyCalls: 200 },
};

type Bucket = { hits: number[]; day: string; dayCount: number };

const buckets = new Map<string, Bucket>();

export type GuardDecision =
  | { allowed: true }
  | { allowed: false; reason: "rate" | "daily"; retryAfterSeconds: number };

function dayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/**
 * Record an upstream-bound call if the client is under both the sliding-window
 * and daily caps, or refuse it without recording. Pure aside from the module
 * bucket map; exported for tests via `checkGuard` with an injectable store.
 */
export function checkGuard(
  store: Map<string, Bucket>,
  key: string,
  limit: RouteLimit,
  now: number,
): GuardDecision {
  const day = dayKey(now);
  const bucket = store.get(key) ?? { hits: [], day, dayCount: 0 };
  if (bucket.day !== day) {
    bucket.day = day;
    bucket.dayCount = 0;
  }
  const recent = bucket.hits.filter((at) => now - at < limit.windowMs);
  if (recent.length >= limit.maxCalls) {
    bucket.hits = recent;
    store.set(key, bucket);
    const oldest = recent[0] ?? now;
    return { allowed: false, reason: "rate", retryAfterSeconds: Math.max(1, Math.ceil((limit.windowMs - (now - oldest)) / 1000)) };
  }
  if (bucket.dayCount >= limit.dailyCalls) {
    bucket.hits = recent;
    store.set(key, bucket);
    const nextDay = Date.parse(`${day}T00:00:00.000Z`) + 24 * 60 * 60 * 1000;
    return { allowed: false, reason: "daily", retryAfterSeconds: Math.max(1, Math.ceil((nextDay - now) / 1000)) };
  }
  recent.push(now);
  bucket.hits = recent;
  bucket.dayCount += 1;
  store.set(key, bucket);
  return { allowed: true };
}

/** Best-effort client identity: forwarded IP header, else a shared bucket. */
export function clientKey(request: Request, route: GuardRoute): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const real = request.headers.get("x-real-ip")?.trim();
  const ip = forwarded || real || "unknown";
  return `${route}:${ip}`;
}

/** Convenience wrapper using the module bucket map. */
export function guardRequest(request: Request, route: GuardRoute, now = Date.now()): GuardDecision {
  return checkGuard(buckets, clientKey(request, route), ROUTE_LIMITS[route], now);
}

/** Test helper: clears all buckets. */
export function resetGuards(): void {
  buckets.clear();
  globalBuckets.clear();
}

/**
 * Shared by model routes in this process. Bound the demo even when the
 * environment setting is missing or malformed. A cold start resets this.
 */
const globalBuckets = new Map<string, Bucket>();
export const DEFAULT_DAILY_CALL_BUDGET = 120;

export function checkGlobalBudget(now: number): GuardDecision {
  const raw = process.env.SCNET_DAILY_CALL_BUDGET;
  const configured = raw && /^\d+$/.test(raw.trim()) ? Number(raw) : NaN;
  const limit = Number.isSafeInteger(configured) && configured > 0 ? configured : DEFAULT_DAILY_CALL_BUDGET;
  return checkGuard(globalBuckets, "global", { windowMs: 24 * 60 * 60 * 1000, maxCalls: limit, dailyCalls: limit }, now);
}

/** 429 JSON response with a Retry-After header. */
export function rateLimitResponse(decision: Extract<GuardDecision, { allowed: false }>, message: string): Response {
  return new Response(
    JSON.stringify({
      error: decision.reason === "daily" ? "DAILY_LIMIT" : "RATE_LIMITED",
      message,
    }),
    {
      status: 429,
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
        "retry-after": String(decision.retryAfterSeconds),
      },
    },
  );
}
