// Acceptance tests AT-1 to AT-7 (SRS Section 6). They run the real app and read /health like a user.
import { spawn } from "node:child_process";
import { createServer, type Server } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { afterEach, expect, test, vi } from "vitest";
import type { EndpointRecord, HealthReport } from "../src/health/health.types.js";

const PROJECT_FOLDER = fileURLToPath(new URL("..", import.meta.url));

const CHECK_INTERVAL_MS = 300;
const REQUEST_TIMEOUT_MS = 1000; // Long enough that a busy computer does not cause a false timeout
const WAIT_LIMIT_MS = 10_000;

vi.setConfig({ testTimeout: 60_000 }); // Longer than all the waits in one test together

type App = ReturnType<typeof startApp>;
type LogLine = { name: string; previous_status: string; new_status: string; reason: string };

// Everything that a test starts adds its stop function here. This also runs after a failed test.
const stopFunctions: (() => Promise<void>)[] = [];

afterEach(async () => {
  await Promise.all(stopFunctions.splice(0).map((stop) => stop()));
});

async function listen(server: Server, port: number): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, resolve);
  });
}

async function close(server: Server): Promise<void> {
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  });
}

// Tries ports from 20000 to 31999. Computers do not hand these out by themselves,
// so no other program takes the port while a service is stopped.
async function findFreePort(): Promise<number> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const port = 20_000 + Math.floor(Math.random() * 12_000);
    const server = createServer();
    try {
      await listen(server, port);
    } catch {
      continue; // This port is taken, so try another one.
    }
    await close(server);
    return port;
  }
  throw new Error("No free port was found.");
}

// Starts a monitored service that can be stopped, started again, slowed down or made to fail once.
async function startService() {
  const port = await findFreePort();
  let server = createServer();

  const service = {
    url: `http://127.0.0.1:${port}/health`,
    delayMs: 0,
    failNextCheck: false,
    async start(): Promise<void> {
      server = createServer((_req, res) => {
        res.statusCode = service.failNextCheck ? 500 : 200;
        service.failNextCheck = false;
        setTimeout(() => res.end(), service.delayMs);
      });
      await listen(server, port);
    },
    async stop(): Promise<void> {
      await close(server);
    },
  };

  stopFunctions.push(service.stop);
  await service.start();
  return service;
}

// Starts src/server.ts as a separate program. Every setting is given here, so .env changes nothing.
function startApp(port: number, urlA: string, urlB: string, urlC: string) {
  const program = spawn(process.execPath, ["--import", "tsx", "src/server.ts"], {
    cwd: PROJECT_FOLDER,
    env: {
      ...process.env,
      PORT: String(port),
      CHECK_INTERVAL_MS: String(CHECK_INTERVAL_MS),
      REQUEST_TIMEOUT_MS: String(REQUEST_TIMEOUT_MS),
      SERVICE_A_NAME: "service-a",
      SERVICE_A_URL: urlA,
      SERVICE_B_NAME: "service-b",
      SERVICE_B_URL: urlB,
      SERVICE_C_NAME: "service-c",
      SERVICE_C_URL: urlC,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const app = {
    healthUrl: `http://127.0.0.1:${port}/health`,
    output: "",
    errorOutput: "",
    hasStopped: false,
    exitCode: null as number | null,
    async stop(): Promise<void> {
      program.kill();
      await stopped;
    },
  };

  program.stdout.setEncoding("utf8").on("data", (text: string) => (app.output += text));
  program.stderr.setEncoding("utf8").on("data", (text: string) => (app.errorOutput += text));

  // "close" comes after the program has ended and all of its output has arrived.
  const stopped = new Promise<void>((resolve) => {
    program.once("close", (exitCode) => {
      app.hasStopped = true;
      app.exitCode = exitCode;
      resolve();
    });
  });

  stopFunctions.push(app.stop);
  return app;
}

async function startAppAndServices() {
  const a = await startService();
  const b = await startService();
  const c = await startService();
  const app = startApp(await findFreePort(), a.url, b.url, c.url);
  return { app, a, b, c };
}

async function readHealth(app: App): Promise<{ httpCode: number; report: HealthReport }> {
  const response = await fetch(app.healthUrl, { signal: AbortSignal.timeout(WAIT_LIMIT_MS) });
  return { httpCode: response.status, report: (await response.json()) as HealthReport };
}

// Reads /health again and again until the report is right, or fails and shows the last report.
async function waitForReport(app: App, goal: string, isRight: (report: HealthReport) => boolean) {
  const deadline = Date.now() + WAIT_LIMIT_MS;
  let lastReport: HealthReport | null = null;

  while (Date.now() < deadline && !app.hasStopped) {
    try {
      const answer = await readHealth(app);
      lastReport = answer.report;
      if (isRight(answer.report)) return answer;
    } catch {
      // The app is not ready to answer yet, so try again.
    }
    await sleep(20);
  }

  throw new Error(
    `${app.hasStopped ? "The app stopped" : "Time ran out"} while waiting for: ${goal}.\n` +
      `Last report: ${JSON.stringify(lastReport, null, 2)}\n` +
      `Error output of the app: ${app.errorOutput || "(empty)"}`,
  );
}

function waitForStatus(app: App, status: HealthReport["status"]) {
  return waitForReport(app, `overall status ${status}`, (report) => report.status === status);
}

function getEndpoint(report: HealthReport, name: string): EndpointRecord {
  const endpoint = report.endpoints.find((record) => record.name === name);
  if (!endpoint) throw new Error(`${name} is not in the report: ${JSON.stringify(report)}`);
  return endpoint;
}

// Stops the app first, so that no log line can still be on its way.
async function stopAndReadStatusChanges(app: App, name: string): Promise<string[]> {
  await app.stop();
  return app.output
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line) as LogLine)
    .filter((line) => line.name === name)
    .map((line) => `${line.previous_status} -> ${line.new_status} (${line.reason})`);
}

test("AT-1: all services running gives UP and all three show their metrics", async () => {
  const { app } = await startAppAndServices();

  const { httpCode, report } = await waitForStatus(app, "UP");

  expect(httpCode).toBe(200);
  expect(report.endpoints).toEqual(
    ["service-a", "service-b", "service-c"].map((name) => ({
      name,
      status: "UP",
      status_since: expect.any(String),
      last_checked_at: expect.any(String),
      response_time_ms: expect.any(Number),
      http_code: 200,
      last_error: null,
      consecutive_failures: 0,
      checks_total: expect.any(Number),
      checks_failed: 0,
      success_percent: 100,
    })),
  );
});

test("AT-2: one stopped service gives DEGRADED and the others stay UP", async () => {
  const { app, b } = await startAppAndServices();
  await waitForStatus(app, "UP");

  await b.stop();
  const { httpCode, report } = await waitForStatus(app, "DEGRADED");

  expect(httpCode).toBe(200);
  expect(getEndpoint(report, "service-a").status).toBe("UP");
  expect(getEndpoint(report, "service-b").status).toBe("DOWN");
  expect(getEndpoint(report, "service-c").status).toBe("UP");
});

test("AT-3: a service that starts again is UP, and the log shows the failure and the recovery", async () => {
  const { app, b } = await startAppAndServices();
  await waitForStatus(app, "UP");
  await b.stop();
  await waitForStatus(app, "DEGRADED");

  await b.start();
  const { report } = await waitForStatus(app, "UP");

  expect(getEndpoint(report, "service-b").status).toBe("UP");
  expect(await stopAndReadStatusChanges(app, "service-b")).toEqual([
    "UNKNOWN -> UP (check_passed)",
    "UP -> DOWN (connection_failed)",
    "DOWN -> UP (check_passed)",
  ]);
});

test("AT-4: one failed check raises checks_failed but never gives DOWN", async () => {
  const { app, b } = await startAppAndServices();
  await waitForStatus(app, "UP");

  b.failNextCheck = true;
  const { report } = await waitForReport(app, "service-b fails once and then passes", (latest) => {
    const { checks_failed, consecutive_failures } = getEndpoint(latest, "service-b");
    return checks_failed > 0 && consecutive_failures === 0;
  });

  expect(getEndpoint(report, "service-b")).toMatchObject({ status: "UP", checks_failed: 1 });
  // The log has every status change, so a short DOWN between two reports would show here.
  expect(await stopAndReadStatusChanges(app, "service-b")).toEqual(["UNKNOWN -> UP (check_passed)"]);
});

test("AT-5: a slow service is DOWN after its second timeout and the others are still checked", async () => {
  const { app, b } = await startAppAndServices();
  await waitForStatus(app, "UP");

  b.delayMs = REQUEST_TIMEOUT_MS * 2;
  const first = await waitForReport(
    app,
    "the first timeout of service-b",
    (report) => getEndpoint(report, "service-b").consecutive_failures === 1,
  );
  const second = await waitForStatus(app, "DEGRADED");

  expect(getEndpoint(first.report, "service-b")).toMatchObject({
    status: "UP",
    last_error: "timeout",
    checks_failed: 1,
  });
  expect(getEndpoint(second.report, "service-b")).toMatchObject({
    status: "DOWN",
    last_error: "timeout",
    consecutive_failures: 2,
    checks_failed: 2,
  });
  // At least two more checks each: they did not wait for the slow service.
  for (const name of ["service-a", "service-c"]) {
    const before = getEndpoint(first.report, name);
    const after = getEndpoint(second.report, name);
    expect(after.status).toBe("UP");
    expect(after.checks_total).toBeGreaterThanOrEqual(before.checks_total + 2);
  }
});

test("AT-6: all services stopped gives DOWN with HTTP 200 within 200 ms", async () => {
  const { app, a, b, c } = await startAppAndServices();
  await waitForStatus(app, "UP");
  await Promise.all([a.stop(), b.stop(), c.stop()]);
  await waitForStatus(app, "DOWN");

  const startedAt = performance.now();
  const { httpCode, report } = await readHealth(app);
  const responseTimeMs = performance.now() - startedAt;

  expect(report.status).toBe("DOWN");
  expect(httpCode).toBe(200);
  expect(responseTimeMs).toBeLessThanOrEqual(200);
});

test("AT-7: a missing or invalid URL stops the app from starting and names the setting", async () => {
  const goodUrl = "http://127.0.0.1:20000/health"; // Never called, because the app does not start
  const cases = [
    { badUrl: "", problem: "SERVICE_B_URL is missing" },
    { badUrl: "not-a-web-address", problem: "SERVICE_B_URL is not valid" },
  ];

  for (const { badUrl, problem } of cases) {
    const app = startApp(await findFreePort(), goodUrl, badUrl, goodUrl);

    // Keeps trying the port until the app has stopped. No try may get an answer.
    const deadline = Date.now() + WAIT_LIMIT_MS;
    while (!app.hasStopped && Date.now() < deadline) {
      const portIsOpen = await readHealth(app).then(() => true, () => false);
      expect(portIsOpen, "the port is open").toBe(false);
      await sleep(20);
    }

    expect(app.hasStopped, "the app stopped by itself").toBe(true);
    expect(app.exitCode).toBe(1);
    expect(app.errorOutput).toContain(problem);
    expect(app.output).not.toContain("is running on");
  }
});
