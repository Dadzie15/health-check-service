// Reads the settings, checks them, and reports every problem at once.

export type Endpoint = {
  name: string;
  url: string;
};

export type Config = {
  port: number;
  checkIntervalMs: number;
  requestTimeoutMs: number;
  endpoints: [Endpoint, Endpoint, Endpoint];
};

type Env = Record<string, string | undefined>;

const MAX_PORT = 65535;
const MAX_TIMER_MS = 2147483647; // The longest time a Node.js timer accepts

// Thrown when settings are wrong. The message has one problem per line.
export class ConfigError extends Error {}

export function loadConfig(env: Env): Config {
  const problems: string[] = [];

  function readRequired(setting: string): string {
    const value = env[setting]?.trim() ?? "";
    if (value === "") {
      problems.push(`${setting} is missing. Add it to your .env file.`);
    }
    return value;
  }

  function readUrl(setting: string): string {
    const value = readRequired(setting);
    // Never put the value in the message: a URL can contain a password.
    if (value !== "" && !isWebAddress(value)) {
      problems.push(`${setting} is not valid. Use a full address that starts with http:// or https://.`);
    } else if (value !== "" && hasLogin(value)) {
      problems.push(`${setting} must not contain a user name or password. Remove them from the address.`);
    }
    return value;
  }

  function readNumber(setting: string, defaultValue: number, max: number): number {
    const value = env[setting]?.trim() ?? "";
    if (value === "") return defaultValue;

    const number = Number(value);
    if (!/^\d+$/.test(value) || number < 1 || number > max) {
      problems.push(`${setting} is not valid. Use a whole number from 1 to ${max}.`);
    }
    return number;
  }

  function readEndpoint(letter: "A" | "B" | "C"): Endpoint {
    return {
      name: readRequired(`SERVICE_${letter}_NAME`),
      url: readUrl(`SERVICE_${letter}_URL`),
    };
  }

  const config: Config = {
    port: readNumber("PORT", 4000, MAX_PORT),
    checkIntervalMs: readNumber("CHECK_INTERVAL_MS", 10000, MAX_TIMER_MS),
    requestTimeoutMs: readNumber("REQUEST_TIMEOUT_MS", 3000, MAX_TIMER_MS),
    endpoints: [readEndpoint("A"), readEndpoint("B"), readEndpoint("C")],
  };

  if (problems.length > 0) throw new ConfigError(problems.join("\n"));
  return config;
}

function isWebAddress(value: string): boolean {
  // The URL class also accepts "http:localhost", so check for the "//" too.
  return /^https?:\/\//i.test(value) && URL.canParse(value);
}

// Node's fetch refuses addresses like http://user:pass@host.
function hasLogin(value: string): boolean {
  const { username, password } = new URL(value);
  return username !== "" || password !== "";
}
