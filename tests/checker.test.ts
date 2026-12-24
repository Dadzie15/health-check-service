// Checks how one check is judged, and that the rounds run on time for every endpoint.
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Config } from "../src/config/endpoints.js";
import { checkEndpoint } from "../src/health/checker.js";
import { createHealthStore } from "../src/health/health-store.js";
import { startChecks } from "../src/health/scheduler.js";
import { logStatusChange } from "../src/logger/logger.js";

vi.mock("../src/logger/logger.js", () => ({ logStatusChange: vi.fn() }));

const TIMEOUT_MS = 4000; // Long enough that a busy computer does not fail a test
const SHORT_TIMEOUT_MS = 50;

const servers: Server[] = [];
let stopChecks = () => {};

beforeEach(() => {
  vi.mocked(logStatusChange).mockClear();
});

afterEach(() => {
  stopChecks();
  stopChecks = () => {};
  vi.useRealTimers();
  vi.unstubAllGlobals();
  for (const server of servers.splice(0)) {
    server.close();
    server.closeAllConnections();
  }
});

// Starts a small test server on any free port and returns its address.
async function startServer(answer: RequestListener): Promise<string> {
  const server = createServer(answer).listen(0);
  servers.push(server);
  await new Promise((resolve) => server.once("listening", resolve));
  return `http://localhost:${(server.address() as AddressInfo).port}`;
}

function configFor(a: string, b: string, c: string, checkIntervalMs: number): Config {
  return {
    port: 4000,
    checkIntervalMs,
    requestTimeoutMs: TIMEOUT_MS,
    endpoints: [
      { name: "a", url: a },
      { name: "b", url: b },
      { name: "c", url: c },
    ],
  };
}

test.each([200, 204, 299])("status %i passes", async (status) => {
  const url = await startServer((_req, res) => res.writeHead(status).end());

  const result = await checkEndpoint(url, TIMEOUT_MS);

  expect(result).toEqual({ error: null, responseTimeMs: expect.any(Number), httpCode: status });
  expect(Number.isInteger(result.responseTimeMs)).toBe(true);
});

test.each([404, 500])("status %i is a bad status", async (status) => {
  const url = await startServer((_req, res) => res.writeHead(status).end());

  expect(await checkEndpoint(url, TIMEOUT_MS)).toEqual({
    error: "bad_status",
    responseTimeMs: expect.any(Number),
    httpCode: status,
  });
});

test("a redirect is a bad status and is not followed", async () => {
  const visited: (string | undefined)[] = [];
  const url = await startServer((req, res) => {
    visited.push(req.url);
    if (req.url === "/new-place") res.end();
    else res.writeHead(302, { location: "/new-place" }).end();
  });

  expect(await checkEndpoint(url, TIMEOUT_MS)).toMatchObject({ error: "bad_status", httpCode: 302 });
  expect(visited).toEqual(["/"]);
});

test("a server that does not answer in time is a timeout", async () => {
  const url = await startServer(() => {});

  expect(await checkEndpoint(url, SHORT_TIMEOUT_MS)).toEqual({
    error: "timeout",
    responseTimeMs: null,
    httpCode: null,
  });
});

test("a closed port is a failed connection", async () => {
  const url = await startServer(() => {});
  await new Promise((resolve) => servers.pop()?.close(resolve));

  expect(await checkEndpoint(url, TIMEOUT_MS)).toEqual({
    error: "connection_failed",
    responseTimeMs: null,
    httpCode: null,
  });
});

test("the body is not read and the connection is closed", async () => {
  const connectionClosed = vi.fn();
  const url = await startServer((_req, res) => {
    res.on("close", connectionClosed);
    res.write("the rest never comes");
  });

  expect(await checkEndpoint(url, TIMEOUT_MS)).toMatchObject({ error: null, httpCode: 200 });
  await vi.waitFor(() => expect(connectionClosed).toHaveBeenCalled());
});

test("a slow endpoint does not delay the others and is never checked twice at once", async () => {
  const slowRequests = vi.fn();
  const slow = await startServer(slowRequests);
  const fast = await startServer((_req, res) => res.end());
  const config = configFor(slow, fast, fast, 50);
  const store = createHealthStore(config.endpoints);

  stopChecks = startChecks(config, store);

  await vi.waitFor(
    () => {
      const [, b, c] = store.getRecords();
      expect(b?.checks_total).toBeGreaterThanOrEqual(3);
      expect(c?.checks_total).toBeGreaterThanOrEqual(3);
    },
    { timeout: TIMEOUT_MS - 1000 },
  );
  expect(store.getRecords()[0]).toMatchObject({ status: "UNKNOWN", checks_total: 0 });
  expect(slowRequests).toHaveBeenCalledTimes(1);
});

test("all endpoints are checked at once, then every interval, and only changes are logged", async () => {
  vi.useFakeTimers();
  const fakeFetch = vi.fn(async () => new Response());
  vi.stubGlobal("fetch", fakeFetch);
  const config = configFor("http://a", "http://b", "http://c", 10000);

  stopChecks = startChecks(config, createHealthStore(config.endpoints));
  expect(fakeFetch).toHaveBeenCalledTimes(3);

  await vi.advanceTimersByTimeAsync(9999);
  expect(fakeFetch).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(1);
  expect(fakeFetch).toHaveBeenCalledTimes(6);

  expect(vi.mocked(logStatusChange).mock.calls).toEqual(
    ["a", "b", "c"].map((name) => [
      { name, previousStatus: "UNKNOWN", newStatus: "UP", reason: "check_passed" },
    ]),
  );

  stopChecks();
  await vi.advanceTimersByTimeAsync(30000);
  expect(fakeFetch).toHaveBeenCalledTimes(6);
});

test("the checks go on when every endpoint is failing", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("no connection"))));
  const config = configFor("http://a", "http://b", "http://c", 10000);
  const store = createHealthStore(config.endpoints);

  stopChecks = startChecks(config, store);
  await vi.advanceTimersByTimeAsync(20000);

  for (const record of store.getRecords()) {
    expect(record).toMatchObject({ status: "DOWN", checks_total: 3, checks_failed: 3 });
  }
  expect(logStatusChange).toHaveBeenCalledTimes(3);
});
