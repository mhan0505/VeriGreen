/**
 * Local monitoring schedule (prototype).
 *
 * The scheduler is a *reminder* layer, never a background network caller: it
 * computes when the next review cycle is due from the last completed run and a
 * cadence the reviewer chose, stores that preference in localStorage, and the
 * UI only shows "due" so a person can start the cycle themselves. No timer
 * fires model requests on its own.
 */

export const SCHEDULE_CADENCES = ["off", "daily", "weekly", "monthly"] as const;
export type ScheduleCadence = (typeof SCHEDULE_CADENCES)[number];

export type ScheduleState = {
  cadence: ScheduleCadence;
  /** ISO timestamp of the last completed monitoring cycle, or null. */
  lastRunAt: string | null;
  /** ISO timestamp when the schedule was configured. */
  configuredAt: string;
};

const STORAGE_KEY = "verigreen.monitoring-schedule.v1";

const CADENCE_MS: Record<Exclude<ScheduleCadence, "off">, number> = {
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
  monthly: 30 * 24 * 60 * 60 * 1000,
};

export const DEFAULT_SCHEDULE: ScheduleState = {
  cadence: "off",
  lastRunAt: null,
  configuredAt: "",
};

export function isScheduleCadence(value: unknown): value is ScheduleCadence {
  return typeof value === "string" && (SCHEDULE_CADENCES as readonly string[]).includes(value);
}

export function parseSchedule(input: unknown): ScheduleState {
  if (!input || typeof input !== "object") return { ...DEFAULT_SCHEDULE };
  const raw = input as Partial<ScheduleState>;
  const cadence = isScheduleCadence(raw.cadence) ? raw.cadence : "off";
  const validIso = (value: unknown): string | null => {
    if (typeof value !== "string" || !value) return null;
    return Number.isNaN(Date.parse(value)) ? null : value;
  };
  return {
    cadence,
    lastRunAt: validIso(raw.lastRunAt),
    configuredAt: validIso(raw.configuredAt) ?? "",
  };
}

/** Next due time in epoch ms, or null when the schedule is off. */
export function nextRunAt(schedule: ScheduleState): number | null {
  if (schedule.cadence === "off") return null;
  const interval = CADENCE_MS[schedule.cadence];
  const anchor = schedule.lastRunAt ? Date.parse(schedule.lastRunAt) : Date.parse(schedule.configuredAt);
  if (Number.isNaN(anchor)) return null;
  return anchor + interval;
}

export type ScheduleStatus = {
  due: boolean;
  nextAt: number | null;
  /** Human-facing reason, stable keys the UI translates. */
  state: "off" | "due" | "scheduled" | "unknown";
};

export function scheduleStatus(schedule: ScheduleState, now: number = Date.now()): ScheduleStatus {
  const next = nextRunAt(schedule);
  if (schedule.cadence === "off") return { due: false, nextAt: null, state: "off" };
  if (next === null) return { due: false, nextAt: null, state: "unknown" };
  if (now >= next) return { due: true, nextAt: next, state: "due" };
  return { due: false, nextAt: next, state: "scheduled" };
}

/** Record a completed monitoring cycle. Turning the schedule on starts the clock now. */
export function markCycleCompleted(schedule: ScheduleState, now: number = Date.now()): ScheduleState {
  return { ...schedule, lastRunAt: new Date(now).toISOString() };
}

export function setCadence(schedule: ScheduleState, cadence: ScheduleCadence, now: number = Date.now()): ScheduleState {
  return {
    ...schedule,
    cadence,
    configuredAt: cadence === "off" ? schedule.configuredAt : new Date(now).toISOString(),
  };
}

export function loadSchedule(): ScheduleState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SCHEDULE };
    return parseSchedule(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SCHEDULE };
  }
}

export function saveSchedule(schedule: ScheduleState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parseSchedule(schedule)));
  } catch {
    /* Storage unavailable: the schedule simply does not persist. */
  }
}
