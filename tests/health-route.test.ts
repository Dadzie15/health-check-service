// Checks the overall status rules and the report that GET /health gives.
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, expect, test, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createHealthStore, type HealthStore } from "../src/health/health-store.js";
import type { CheckResult, OverallStatus, Status } from "../src/health/health.types.js";
import { getOverallStatus } from "../src/health/overall-status.js";

const passed: CheckResult = { error: null, responseTimeMs: 12, httpCode: 200 };
const failed: CheckResult = { error: "connection_failed", responseTimeMs: null, httpCode: null };

const endpoints = [
  { name: "a", url: "http://monitored.test:3001/health" },
  { name: "b", url: "http://monitored.test:3002/health" },
  { name: "c", url: "http://monitored.test:3003/health" },
];

const servers: Server[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const server of servers.splice(0)) server.close();
});

// Starts the app on any free port and returns the address of its report.
async function startApp(store: HealthStore): Promise<string> {
  const server = createApp(store).listen(0);
  servers.push(server);
  await new Promise((resolve) => server.once("listening", resolve));
  return `http://localhost:${(server.address() as AddressInfo).port}/health`;
}

// Saves the same result twice for one endpoint, because two failures mean DOWN.
function saveTwice(store: HealthStore, index: number, result: CheckResult): void {
  store.save(index, result);
  store.save(index, result);
}

test.each<[Status, Status, Status, OverallStatus]>([
  ["UP", "UP", "UP", "UP"],
  ["DOWN", "UP", "UP", "DEGRADED"],
  ["UP", "DOWN", "DOWN", "DEGRADED"],
  ["UP", "DOWN", "UNKNOWN", "DEGRADED"],
  ["DOWN", "UNKNOWN", "UNKNOWN", "DEGRADED"],
  ["DOWN", "DOWN", "UNKNOWN", "DEGRADED"],
  ["DOWN", "DOWN", "DOWN", "DOWN"],
  ["UP", "UP", "UNKNOWN", "UNKNOWN"],
  ["UNKNOWN", "UNKNOWN", "UNKNOWN", "UNKNOWN"],
])("%s, %s and %s give %s", (a, b, c, overall) => {
  expect(getOverallStatus([a, b, c])).toBe(overall);
});

test("before the first check, the report is UNKNOWN and has the starting values", async () => {
  const url = await startApp(createHealthStore(endpoints));

  const response = await fetch(url);

  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("application/json");
  // toStrictEqual also fails when a field is missing, extra or has another name.
  expect(await response.json()).toStrictEqual({
    status: "UNKNOWN",
    generated_at: expect.any(String),
    endpoints: ["a", "b", "c"].map((name) => ({
      name,
      status: "UNKNOWN",
      status_since: expect.any(String),
      last_checked_at: null,
      response_time_ms: null,
      http_code: null,
      last_error: null,
      consecutive_failures: 0,
      checks_total: 0,
      checks_failed: 0,
      success_percent: null,
    })),
  });
});

test("generated_at is the time now, in UTC and ISO 8601", async () => {
  const url = await startApp(createHealthStore(endpoints));

  const before = Date.now();
  const { generated_at } = await (await fetch(url)).json();
  const after = Date.now();

  expect(new Date(generated_at).toISOString()).toBe(generated_at);
  expect(Date.parse(generated_at)).toBeGreaterThanOrEqual(before);
  expect(Date.parse(generated_at)).toBeLessThanOrEqual(after);
});

test("all endpoints UP give UP", async () => {
  const store = createHealthStore(endpoints);
  for (const index of [0, 1, 2]) store.save(index, passed);

  const response = await fetch(await startApp(store));

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ status: "UP", endpoints: store.getRecords() });
});

test("one endpoint DOWN gives DEGRADED with HTTP 200", async () => {
  const store = createHealthStore(endpoints);
  store.save(0, passed);
  saveTwice(store, 1, failed);
  store.save(2, passed);

  const response = await fetch(await startApp(store));

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    status: "DEGRADED",
    endpoints: [
      { name: "a", status: "UP" },
      { name: "b", status: "DOWN", last_error: "connection_failed", consecutive_failures: 2 },
      { name: "c", status: "UP" },
    ],
  });
});

test("all endpoints DOWN give DOWN with HTTP 200", async () => {
  const store = createHealthStore(endpoints);
  for (const index of [0, 1, 2]) saveTwice(store, index, failed);

  const response = await fetch(await startApp(store));

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ status: "DOWN" });
});

test("opening /health sends no request to the monitored services", async () => {
  const store = createHealthStore(endpoints);
  const url = await startApp(store);
  const fetchSpy = vi.spyOn(globalThis, "fetch");

  for (let i = 0; i < 5; i++) await fetch(url);

  // The only requests are the five that this test sent to /health itself.
  expect(fetchSpy.mock.calls).toEqual(Array(5).fill([url]));
  expect(store.getRecords().map((record) => record.checks_total)).toEqual([0, 0, 0]);
});

test("the report shows no URL", async () => {
  const store = createHealthStore(endpoints);
  store.save(0, passed);
  saveTwice(store, 1, failed);

  const text = await (await fetch(await startApp(store))).text();

  expect(text).not.toContain("://");
  expect(text).not.toContain("monitored.test");
});
