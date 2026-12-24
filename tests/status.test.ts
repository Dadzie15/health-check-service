// Checks the rules for UP and DOWN, the counters and the times.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createHealthStore } from "../src/health/health-store.js";
import type { CheckResult } from "../src/health/health.types.js";

const passed: CheckResult = { error: null, responseTimeMs: 12, httpCode: 200 };
const badStatus: CheckResult = { error: "bad_status", responseTimeMs: 8, httpCode: 500 };
const timedOut: CheckResult = { error: "timeout", responseTimeMs: null, httpCode: null };

const endpoints = [
  { name: "a", url: "http://a" },
  { name: "b", url: "http://b" },
  { name: "c", url: "http://c" },
];

const START = "2026-12-23T10:00:00.000Z";

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(START) });
});

afterEach(() => {
  vi.useRealTimers();
});

// Saves each result for endpoint A, one second apart, and returns its store.
function storeAfter(...results: CheckResult[]) {
  const store = createHealthStore(endpoints);
  for (const result of results) {
    vi.advanceTimersByTime(1000);
    store.save(0, result);
  }
  return store;
}

test("before the first check, every endpoint is UNKNOWN and in order", () => {
  expect(createHealthStore(endpoints).getRecords()).toEqual(
    ["a", "b", "c"].map((name) => ({
      name,
      status: "UNKNOWN",
      status_since: START,
      last_checked_at: null,
      response_time_ms: null,
      http_code: null,
      last_error: null,
      consecutive_failures: 0,
      checks_total: 0,
      checks_failed: 0,
      success_percent: null,
    })),
  );
});

test("one passed check makes an endpoint UP", () => {
  const store = createHealthStore(endpoints);

  expect(store.save(0, passed)).toEqual({
    name: "a",
    previousStatus: "UNKNOWN",
    newStatus: "UP",
    reason: "check_passed",
  });
  expect(store.save(0, passed)).toBeNull();
});

test("one failure does not change UNKNOWN, but two in a row mean DOWN", () => {
  const store = storeAfter(timedOut);
  expect(store.getRecords()[0]).toMatchObject({ status: "UNKNOWN", consecutive_failures: 1 });

  expect(store.save(0, timedOut)).toMatchObject({ previousStatus: "UNKNOWN", newStatus: "DOWN" });
});

test("one failure keeps an UP endpoint UP and only raises the counters", () => {
  const store = storeAfter(passed, badStatus);

  expect(store.getRecords()[0]).toEqual({
    name: "a",
    status: "UP",
    status_since: "2026-12-23T10:00:01.000Z",
    last_checked_at: "2026-12-23T10:00:02.000Z",
    response_time_ms: 8,
    http_code: 500,
    last_error: "bad_status",
    consecutive_failures: 1,
    checks_total: 2,
    checks_failed: 1,
    success_percent: 50,
  });
});

test("failures that are not in a row never mean DOWN", () => {
  const store = storeAfter(passed, timedOut, passed, timedOut);

  expect(store.getRecords()[0]).toMatchObject({
    status: "UP",
    status_since: "2026-12-23T10:00:01.000Z",
    consecutive_failures: 1,
    checks_failed: 2,
  });
});

test("two failures in a row mean DOWN, with the latest reason", () => {
  const store = storeAfter(passed, badStatus);

  expect(store.save(0, timedOut)).toEqual({
    name: "a",
    previousStatus: "UP",
    newStatus: "DOWN",
    reason: "timeout",
  });
  expect(store.save(0, timedOut)).toBeNull();
});

test("one passed check brings a DOWN endpoint back UP", () => {
  const store = storeAfter(passed, timedOut, timedOut);

  expect(store.save(0, passed)).toEqual({
    name: "a",
    previousStatus: "DOWN",
    newStatus: "UP",
    reason: "check_passed",
  });
  expect(store.getRecords()[0]).toMatchObject({
    consecutive_failures: 0,
    last_error: null,
    checks_total: 4,
    checks_failed: 2,
  });
});

test("status_since changes only when the status changes", () => {
  const store = storeAfter(passed, passed, timedOut, timedOut, timedOut);

  expect(store.getRecords()[0]).toMatchObject({
    status: "DOWN",
    status_since: "2026-12-23T10:00:04.000Z",
    last_checked_at: "2026-12-23T10:00:05.000Z",
  });
});

test("success_percent is rounded to one decimal place", () => {
  expect(storeAfter(passed, passed, timedOut).getRecords()[0]?.success_percent).toBe(66.7);
  expect(storeAfter(timedOut).getRecords()[0]?.success_percent).toBe(0);
  expect(storeAfter(passed).getRecords()[0]?.success_percent).toBe(100);
});

test("endpoints with the same name keep separate records", () => {
  const store = createHealthStore([
    { name: "same", url: "http://a" },
    { name: "same", url: "http://b" },
  ]);

  store.save(1, passed);

  expect(store.getRecords().map((record) => record.status)).toEqual(["UNKNOWN", "UP"]);
});

test("changing a copy does not change the saved record", () => {
  const store = createHealthStore(endpoints);
  const [copy] = store.getRecords();
  if (copy) copy.status = "DOWN";

  expect(store.getRecords()[0]?.status).toBe("UNKNOWN");
});
