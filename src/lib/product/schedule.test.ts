import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SCHEDULE,
  isScheduleCadence,
  markCycleCompleted,
  nextRunAt,
  parseSchedule,
  scheduleStatus,
  setCadence,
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
});
