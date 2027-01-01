import type { LifecycleStatus } from "./monitoring-center.ts";

export type MonitorServiceState = {
  configured: boolean;
  misconfigured?: boolean;
  mode: "service" | "local";
  reachable: boolean;
  fetchedAt: string;
  error?: "unreachable" | "invalid_response" | "misconfigured";
  health?: {
    ok: boolean;
    scheduler: {
      enabled: boolean;
      ticks: number;
      lastTickAt: string | null;
      lastSuccessfulTickAt: string | null;
      lastError: string | null;
    };
    availability: string;
  };
  events: MonitorServiceEvent[];
};

export type MonitorServiceEvent = {
  id: string;
  title: string;
  summary: string;
  source_url: string;
  published_at: string | null;
  first_seen_at: string;
  first_seen_hkt: string;
  status: LifecycleStatus;
  priority: "urgent" | "high" | "normal" | "low";
  priority_rule: string;
  priority_reasons: string[];
};

const STATUSES: LifecycleStatus[] = ["new", "seen", "in_progress", "resolved", "reopened"];
const PRIORITIES = ["urgent", "high", "normal", "low"] as const;
const text = (value: unknown, max = 1200) =>
  typeof value === "string" ? value.slice(0, max) : "";

/**
 * Parses the server route response. Event text came from third-party pages and
 * is kept as plain data: it is only displayed, never interpreted as an instruction.
 */
export function parseMonitorServiceState(input: unknown): MonitorServiceState {
  const data = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const fallback: MonitorServiceState = {
    configured: false, mode: "local", reachable: false, fetchedAt: new Date().toISOString(), events: [],
  };
  if (data.configured !== true) {
    return data.misconfigured === true
      ? { ...fallback, misconfigured: true, error: "misconfigured" }
      : fallback;
  }
  const healthRaw = (data.health && typeof data.health === "object" ? data.health : null) as Record<string, unknown> | null;
  const schedulerRaw = (healthRaw?.scheduler && typeof healthRaw.scheduler === "object"
    ? healthRaw.scheduler : {}) as Record<string, unknown>;
  const health = healthRaw ? {
    ok: healthRaw.ok === true,
    scheduler: {
      enabled: schedulerRaw.enabled === true,
      ticks: Number.isFinite(Number(schedulerRaw.ticks)) ? Math.max(0, Number(schedulerRaw.ticks)) : 0,
      lastTickAt: typeof schedulerRaw.lastTickAt === "string" ? schedulerRaw.lastTickAt : null,
      lastSuccessfulTickAt: typeof schedulerRaw.lastSuccessfulTickAt === "string" ? schedulerRaw.lastSuccessfulTickAt : null,
      lastError: typeof schedulerRaw.lastError === "string" ? schedulerRaw.lastError.slice(0, 200) : null,
    },
    availability: text(healthRaw.availability, 300),
  } : undefined;
  const events = Array.isArray(data.events) ? data.events.slice(0, 50).flatMap((row): MonitorServiceEvent[] => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    if (typeof item.id !== "string" || !item.id || typeof item.title !== "string") return [];
    if (typeof item.source_url !== "string" || !/^https:\/\//.test(item.source_url)) return [];
    const status = STATUSES.includes(item.status as LifecycleStatus) ? item.status as LifecycleStatus : "new";
    const priority = PRIORITIES.includes(item.priority as typeof PRIORITIES[number])
      ? item.priority as typeof PRIORITIES[number] : "low";
    return [{
      id: item.id.slice(0, 80),
      title: item.title.slice(0, 1200),
      summary: text(item.summary, 2400),
      source_url: item.source_url.slice(0, 2048),
      published_at: typeof item.published_at === "string" ? item.published_at.slice(0, 40) : null,
      first_seen_at: text(item.first_seen_at, 40),
      first_seen_hkt: text(item.first_seen_hkt, 10),
      status,
      priority,
      priority_rule: text(item.priority_rule, 20),
      priority_reasons: Array.isArray(item.priority_reasons)
        ? item.priority_reasons.filter((value): value is string => typeof value === "string").slice(0, 8) : [],
    }];
  }) : [];
  return {
    configured: true,
    mode: "service",
    reachable: data.reachable === true,
    fetchedAt: text(data.fetchedAt, 40) || new Date().toISOString(),
    ...(data.error === "unreachable" || data.error === "invalid_response" ? { error: data.error } : {}),
    ...(health ? { health } : {}),
    events,
  };
}

export async function fetchMonitorService(signal?: AbortSignal): Promise<MonitorServiceState> {
  try {
    const response = await fetch("/api/monitor", {
      method: "GET", credentials: "same-origin", signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return { ...parseMonitorServiceState(null), error: undefined };
    return parseMonitorServiceState(await response.json());
  } catch {
    return parseMonitorServiceState(null);
  }
}
