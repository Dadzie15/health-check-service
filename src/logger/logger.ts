// Writes one log line when an endpoint goes up or down. It never logs a URL.
import { pino } from "pino";
import type { StatusChange } from "../health/health.types.js";

const logger = pino({
  base: null, // Leaves out the process id and the computer's name
  timestamp: pino.stdTimeFunctions.isoTime,
});

export function logStatusChange(change: StatusChange): void {
  const level = change.newStatus === "DOWN" ? "warn" : "info";
  logger[level](
    {
      name: change.name,
      previous_status: change.previousStatus,
      new_status: change.newStatus,
      reason: change.reason,
    },
    "status changed",
  );
}
