// Only the last observation per operation lives in this page. Never retain a
// request, URL, body, model name, error message or workspace identifier here.
const routes = {
  "/api/agent-plan": "planner",
  "/api/explain": "explain",
  "/api/extract": "extract",
  "/api/report": "report",
  "/api/hkex": "hkex",
  "/api/signals": "hkma",
} as const;

export type Service = (typeof routes)[keyof typeof routes] | "graph";
type Operation = Service | "graphHealth" | "plannerConfig" | "explainConfig" | "extractConfig";
export type Observation = Readonly<{
  at: string;
  outcome:
    | "received"
    | "httpError"
    | "noResponse"
    | "timeout"
    | "cancelled"
    | "configured"
    | "unconfigured"
    | "unknownConfig";
  status?: number;
}>;
type Snapshot = Readonly<Partial<Record<Operation, Observation>>>;
const empty: Snapshot = {};
let snapshot = empty;
const listeners = new Set<() => void>();

export function getServiceStatus(): Snapshot {
  return typeof window === "undefined" ? empty : snapshot;
}

export function subscribeServiceStatus(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function record(operation: Operation, result: Observation) {
  snapshot = { ...snapshot, [operation]: result };
  for (const listener of listeners) listener();
}

function method(input: RequestInfo | URL, init?: RequestInit) {
  return (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
}

function identify(input: RequestInfo | URL, init?: RequestInit): Operation | undefined {
  if (typeof window === "undefined") return;
  let url: URL;
  try {
    url = new URL(input instanceof Request ? input.url : input, window.location.href);
    // Only the configured graph can be cross-origin. Do not confuse its
    // connection check with a completed analysis or a local file replay.
    if (url.pathname.endsWith("/health") || url.pathname.endsWith("/analyze")) {
      const base = import.meta.env?.VITE_ANALYSIS_URL ?? "http://127.0.0.1:8787";
      const endpoint = new URL(`${base.replace(/\/$/, "")}/`, window.location.href);
      const verb = method(input, init);
      if (verb === "GET" && url.href === new URL("health", endpoint).href) return "graphHealth";
      if (verb === "POST" && url.href === new URL("analyze", endpoint).href) return "graph";
    }
  } catch {
    return;
  }
  if (url.origin !== window.location.origin || !Object.hasOwn(routes, url.pathname)) return;
  const service = routes[url.pathname as keyof typeof routes];
  const verb = method(input, init);
  if (service === "hkma" || service === "hkex") return verb === "GET" ? service : undefined;
  if (verb === "POST") return service;
  if (verb === "GET" && service !== "report") return `${service}Config`;
}

async function observe(operation: Operation, input: RequestInfo | URL, init?: RequestInit) {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch (error) {
    const name = error instanceof Error ? error.name : undefined;
    record(operation, {
      at: new Date().toISOString(),
      outcome:
        name === "TimeoutError" ? "timeout" : name === "AbortError" ? "cancelled" : "noResponse",
    });
    throw error;
  }
  const result: Observation = {
    at: new Date().toISOString(),
    status: response.status,
    outcome: response.ok ? "received" : "httpError",
  };
  record(operation, result);

  // The three public configuration GETs can return HTTP 200 with configured:false.
  // Read a copy without delaying the caller or touching any operation payload.
  if (response.ok && operation.endsWith("Config")) {
    void readConfiguration(response).then((outcome) => {
      if (snapshot[operation] === result) record(operation, { ...result, outcome });
    });
  }
  return response;
}

async function readConfiguration(response: Response): Promise<Observation["outcome"]> {
  try {
    const info: unknown = await response.clone().json();
    if (
      info &&
      typeof info === "object" &&
      "configured" in info &&
      typeof info.configured === "boolean"
    ) {
      return info.configured ? "configured" : "unconfigured";
    }
  } catch {
    // The original response (including any parse failure) still belongs to the caller.
  }
  return "unknownConfig";
}

export function serviceFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const operation = identify(input, init);
  return operation ? observe(operation, input, init) : fetch(input, init);
}
