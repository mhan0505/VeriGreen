import type { MonitorServiceEvent, MonitorServiceState } from "./monitoring-service.ts";

type FetchLike = typeof fetch;
type Env = { url?: string; token?: string };
type Options = {
  fetchImpl?: FetchLike;
  env?: Env;
  now?: () => string;
  cache?: boolean;
};

const CACHE_MS = 15_000;
const TIMEOUT_MS = 4000;
const MAX_BODY = 512 * 1024;
let cache: { key: string; at: number; state: MonitorServiceState } | null = null;

function readEnv(): Env {
  // Only server-side variable names are read here; nothing is accepted from the browser.
  return { url: process.env.VERIGREEN_MONITOR_URL, token: process.env.VERIGREEN_MONITOR_TOKEN };
}

/** https anywhere, or http only to the local machine. Never credentials in the URL. */
export function parseMonitorBase(raw: string | undefined): URL | null {
  if (!raw || !raw.trim()) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.username || url.password || (url.protocol !== "https:" && url.protocol !== "http:")) return null;
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (url.protocol === "http:" && !loopback) return null;
  url.search = "";
  url.hash = "";
  return url;
}

function cleanText(value: unknown, max = 1200) {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function sanitizeHealth(input: unknown) {
  if (!input || typeof input !== "object") return undefined;
  const data = input as Record<string, unknown>;
  const scheduler = (data.scheduler && typeof data.scheduler === "object" ? data.scheduler : {}) as Record<string, unknown>;
  return {
    ok: data.ok === true,
    scheduler: {
      enabled: scheduler.enabled === true,
      ticks: Number.isFinite(Number(scheduler.ticks)) ? Math.max(0, Number(scheduler.ticks)) : 0,
      lastTickAt: typeof scheduler.lastTickAt === "string" ? scheduler.lastTickAt.slice(0, 40) : null,
      lastSuccessfulTickAt: typeof scheduler.lastSuccessfulTickAt === "string" ? scheduler.lastSuccessfulTickAt.slice(0, 40) : null,
      lastError: typeof scheduler.lastError === "string" ? scheduler.lastError.slice(0, 200) : null,
    },
    availability: cleanText(data.availability, 300),
  };
}

const STATUSES = ["new", "seen", "in_progress", "resolved", "reopened"] as const;
const PRIORITIES = ["urgent", "high", "normal", "low"] as const;

function sanitizeEvents(input: unknown): MonitorServiceEvent[] {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 50).flatMap((row): MonitorServiceEvent[] => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    if (typeof item.id !== "string" || !item.id || typeof item.title !== "string") return [];
    if (typeof item.source_url !== "string" || !/^https:\/\//.test(item.source_url)) return [];
    return [{
      id: item.id.slice(0, 80),
      title: item.title.slice(0, 1200),
      summary: cleanText(item.summary, 2400),
      source_url: item.source_url.slice(0, 2048),
      published_at: typeof item.published_at === "string" ? item.published_at.slice(0, 40) : null,
      first_seen_at: cleanText(item.first_seen_at, 40),
      first_seen_hkt: cleanText(item.first_seen_hkt, 10),
      status: STATUSES.includes(item.status as typeof STATUSES[number])
        ? item.status as typeof STATUSES[number] : "new",
      priority: PRIORITIES.includes(item.priority as typeof PRIORITIES[number])
        ? item.priority as typeof PRIORITIES[number] : "low",
      priority_rule: cleanText(item.priority_rule, 20),
      priority_reasons: Array.isArray(item.priority_reasons)
        ? item.priority_reasons.filter((value): value is string => typeof value === "string").slice(0, 8) : [],
    }];
  });
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.length > MAX_BODY) throw new Error("Response too large");
  return JSON.parse(text);
}

export function localModeState(now = new Date().toISOString()): MonitorServiceState {
  return { configured: false, mode: "local", reachable: false, fetchedAt: now, events: [] };
}

export async function monitorServiceState(options: Options = {}): Promise<MonitorServiceState> {
  const env = options.env ?? readEnv();
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => new Date().toISOString());
  const base = parseMonitorBase(env.url);
  if (env.url && !base) {
    return { ...localModeState(now()), misconfigured: true, error: "misconfigured" };
  }
  if (!base) return localModeState(now());
  const key = base.href;
  const nowMs = Date.now();
  if (options.cache !== false && cache && cache.key === key && nowMs - cache.at < CACHE_MS) {
    return cache.state;
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  if (env.token) headers.Authorization = `Bearer ${env.token}`;
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const [healthResponse, eventsResponse] = await Promise.all([
      fetchImpl(`${base.href}health`, { headers, signal, redirect: "error" }),
      fetchImpl(`${base.href}events?limit=50`, { headers, signal, redirect: "error" }),
    ]);
    if (!healthResponse.ok || !eventsResponse.ok) {
      const state: MonitorServiceState = {
        configured: true, mode: "service", reachable: false, fetchedAt: now(), error: "unreachable", events: [],
      };
      return state;
    }
    const [healthRaw, eventsRaw] = await Promise.all([readJson(healthResponse), readJson(eventsResponse)]);
    if (!healthRaw || typeof healthRaw !== "object") {
      return { configured: true, mode: "service", reachable: false, fetchedAt: now(), error: "invalid_response", events: [] };
    }
    const events = sanitizeEvents((eventsRaw as { events?: unknown })?.events);
    const state: MonitorServiceState = {
      configured: true, mode: "service", reachable: true, fetchedAt: now(),
      health: sanitizeHealth(healthRaw), events,
    };
    if (options.cache !== false) cache = { key, at: Date.now(), state };
    return state;
  } catch {
    return { configured: true, mode: "service", reachable: false, fetchedAt: now(), error: "unreachable", events: [] };
  }
}

export async function monitorResponse(_request: Request, options: Options = {}) {
  const state = await monitorServiceState(options);
  return Response.json(state, {
    status: 200,
    headers: { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" },
  });
}
