import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SCHEDULE,
  isScheduleCadence,
  markCycleCompleted,
  nextRunAt,
  parseSchedule,
  scheduleStatus,
  setAutoRun,
  setCadence,
  shouldAutoRun,
} from "./schedule.ts";

const T0 = Date.UTC(2026, 0, 10, 9, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

test("schedule is off by default and never due", () => {
  const status = scheduleStatus(DEFAULT_SCHEDULE, T0);
  assert.equal(status.state, "off");
  assert.equal(status.due, false);
  assert.equal(nextRunAt(DEFAULT_SCHEDULE), null);
});

test("daily schedule becomes due one day after it was configured", () => {
  const schedule = setCadence(DEFAULT_SCHEDULE, "daily", T0);
  assert.equal(scheduleStatus(schedule, T0 + DAY - 1).due, false);
  assert.equal(scheduleStatus(schedule, T0 + DAY).due, true);
  assert.equal(scheduleStatus(schedule, T0 + DAY).state, "due");
  assert.equal(nextRunAt(schedule), T0 + DAY);
});

test("completed cycle resets the next due time", () => {
  let schedule = setCadence(DEFAULT_SCHEDULE, "weekly", T0);
  schedule = markCycleCompleted(schedule, T0 + DAY);
  assert.equal(nextRunAt(schedule), T0 + 8 * DAY);
  assert.equal(scheduleStatus(schedule, T0 + 2 * DAY).due, false);
});

test("changing cadence reschedules from now and turning off clears due", () => {
  const weekly = setCadence(setCadence(DEFAULT_SCHEDULE, "weekly", T0), "daily", T0 + 3 * DAY);
  assert.equal(nextRunAt(weekly), T0 + 4 * DAY);
  const off = setCadence(weekly, "off", T0 + 4 * DAY);
  assert.equal(scheduleStatus(off, T0 + 100 * DAY).due, false);
});

test("parseSchedule rejects junk and keeps valid fields", () => {
  assert.deepEqual(parseSchedule(null), { ...DEFAULT_SCHEDULE });
  assert.equal(parseSchedule({ cadence: "hourly" }).cadence, "off");
  assert.equal(isScheduleCadence("monthly"), true);
  const parsed = parseSchedule({
    cadence: "monthly",
    lastRunAt: "2026-01-10T09:00:00.000Z",
    configuredAt: "not-a-date",
  });
  assert.equal(parsed.cadence, "monthly");
  assert.equal(parsed.lastRunAt, "2026-01-10T09:00:00.000Z");
  assert.equal(parsed.configuredAt, "");
  assert.equal(parsed.autoRun, false);
  assert.equal(parseSchedule({ cadence: "daily", autoRun: true }).autoRun, true);
});

test("in-tab auto-run starts only when opted in, due, idle, sourced and consented", () => {
  const due = markCycleCompleted(setCadence(DEFAULT_SCHEDULE, "daily", T0), T0 + DAY);
  const base = { now: T0 + 2 * DAY, active: false, hasSources: true, graphConsent: true };
  // Opt-in is separate from cadence.
  assert.equal(shouldAutoRun(due, base), false);
  const auto = setAutoRun(due, true);
  assert.equal(shouldAutoRun(auto, base), true);
  assert.equal(shouldAutoRun(auto, { ...base, now: T0 + DAY - 1 }), false);
  assert.equal(shouldAutoRun(auto, { ...base, active: true }), false);
  assert.equal(shouldAutoRun(auto, { ...base, hasSources: false }), false);
  assert.equal(shouldAutoRun(auto, { ...base, graphConsent: false }), false);
  assert.equal(shouldAutoRun(setAutoRun(setCadence(DEFAULT_SCHEDULE, "off", T0), true), base), false);
  assert.equal(setAutoRun(auto, true).autoRun, true);
  assert.equal(setAutoRun(auto, false).autoRun, false);
});
