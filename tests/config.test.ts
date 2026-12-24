// Checks that good settings are read and bad settings are reported.
import { expect, test } from "vitest";
import { ConfigError, loadConfig } from "../src/config/endpoints.js";

const goodEnv = {
  PORT: "4100",
  CHECK_INTERVAL_MS: "5000",
  REQUEST_TIMEOUT_MS: "2000",
  SERVICE_A_NAME: "service-a",
  SERVICE_A_URL: "http://localhost:3001/health",
  SERVICE_B_NAME: "service-b",
  SERVICE_B_URL: "https://example.com/health",
  SERVICE_C_NAME: "service-c",
  SERVICE_C_URL: "http://localhost:3003/health",
};

// Loads the good settings with some changes, and returns the lines of the error.
function problemsWith(changes: Record<string, string | undefined>): string[] {
  try {
    loadConfig({ ...goodEnv, ...changes });
  } catch (error) {
    if (error instanceof ConfigError) return error.message.split("\n");
    throw error;
  }
  return [];
}

test("correct settings are returned, with the endpoints in order", () => {
  expect(loadConfig(goodEnv)).toEqual({
    port: 4100,
    checkIntervalMs: 5000,
    requestTimeoutMs: 2000,
    endpoints: [
      { name: "service-a", url: "http://localhost:3001/health" },
      { name: "service-b", url: "https://example.com/health" },
      { name: "service-c", url: "http://localhost:3003/health" },
    ],
  });
});

test.each([undefined, "", "  "])("the port and timings have defaults when set to %j", (value) => {
  const config = loadConfig({
    ...goodEnv,
    PORT: value,
    CHECK_INTERVAL_MS: value,
    REQUEST_TIMEOUT_MS: value,
  });

  expect(config).toMatchObject({ port: 4000, checkIntervalMs: 10000, requestTimeoutMs: 3000 });
});

test.each([undefined, "", "  "])("a required setting is missing when set to %j", (value) => {
  expect(problemsWith({ SERVICE_B_URL: value })).toEqual([
    "SERVICE_B_URL is missing. Add it to your .env file.",
  ]);
  expect(problemsWith({ SERVICE_A_NAME: value })).toEqual([
    "SERVICE_A_NAME is missing. Add it to your .env file.",
  ]);
});

test.each(["not-a-url", "http://", "http:localhost", "localhost:3002", "ftp://localhost"])(
  "the address %s is refused",
  (value) => {
    expect(problemsWith({ SERVICE_B_URL: value })).toEqual([
      "SERVICE_B_URL is not valid. Use a full address that starts with http:// or https://.",
    ]);
  },
);

test.each(["http://user:my-password@private-host", "https://user@private-host", "http://:my-password@private-host"])(
  "an address with a user name or password is refused and not shown: %s",
  (value) => {
    expect(problemsWith({ SERVICE_B_URL: value })).toEqual([
      "SERVICE_B_URL must not contain a user name or password. Remove them from the address.",
    ]);
  },
);

test.each(["10s", "-5", "1.5", "abc", "0", "1e3"])("the number %s is refused", (value) => {
  expect(problemsWith({ PORT: value, CHECK_INTERVAL_MS: value, REQUEST_TIMEOUT_MS: value })).toEqual([
    "PORT is not valid. Use a whole number from 1 to 65535.",
    "CHECK_INTERVAL_MS is not valid. Use a whole number from 1 to 2147483647.",
    "REQUEST_TIMEOUT_MS is not valid. Use a whole number from 1 to 2147483647.",
  ]);
});

test("the largest numbers are accepted and one more is refused", () => {
  expect(
    problemsWith({ PORT: "65535", CHECK_INTERVAL_MS: "2147483647", REQUEST_TIMEOUT_MS: "2147483647" }),
  ).toEqual([]);
  expect(
    problemsWith({ PORT: "65536", CHECK_INTERVAL_MS: "2147483648", REQUEST_TIMEOUT_MS: "2147483648" }),
  ).toHaveLength(3);
});

test("several problems are reported together", () => {
  expect(
    problemsWith({ CHECK_INTERVAL_MS: "abc", SERVICE_A_NAME: undefined, SERVICE_C_URL: "not-a-url" }),
  ).toEqual([
    "CHECK_INTERVAL_MS is not valid. Use a whole number from 1 to 2147483647.",
    "SERVICE_A_NAME is missing. Add it to your .env file.",
    "SERVICE_C_URL is not valid. Use a full address that starts with http:// or https://.",
  ]);
});

test("the address is never shown in the error message", () => {
  const message = problemsWith({ SERVICE_B_URL: "ftp://user:my-password@private-host" }).join("\n");

  expect(message).toContain("SERVICE_B_URL");
  expect(message).not.toMatch(/user|my-password|private-host/);
});
