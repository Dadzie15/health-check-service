// Checks every endpoint at once, then again and again, each on its own timer.
import type { Config } from "../config/endpoints.js";
import { logStatusChange } from "../logger/logger.js";
import { checkEndpoint } from "./checker.js";
import type { HealthStore } from "./health-store.js";

// Returns a function that stops all the timers.
export function startChecks(config: Config, store: HealthStore): () => void {
  const timers = config.endpoints.map((endpoint, index) => {
    let isChecking = false;

    async function runCheck(): Promise<void> {
      if (isChecking) return; // The last check is still running, so skip this turn.
      isChecking = true;
      try {
        const result = await checkEndpoint(endpoint.url, config.requestTimeoutMs);
        const change = store.save(index, result);
        if (change) logStatusChange(change);
      } finally {
        isChecking = false;
      }
    }

    void runCheck();
    return setInterval(runCheck, config.checkIntervalMs);
  });

  return () => timers.forEach((timer) => clearInterval(timer));
}
