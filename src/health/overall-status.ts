// Turns the statuses of the endpoints into one overall status (SRS Section 3.1).
import type { OverallStatus, Status } from "./health.types.js";

export function getOverallStatus(statuses: Status[]): OverallStatus {
  if (statuses.every((status) => status === "DOWN")) return "DOWN";
  if (statuses.includes("DOWN")) return "DEGRADED";
  if (statuses.includes("UNKNOWN")) return "UNKNOWN";
  return "UP";
}
