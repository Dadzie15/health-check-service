// The shapes of the data that the health checker works with.

export type Status = "UP" | "DOWN" | "UNKNOWN";

export type ErrorReason = "timeout" | "connection_failed" | "bad_status";

// The result of one check. The check passed when error is null.
export type CheckResult = {
  error: ErrorReason | null;
  responseTimeMs: number | null;
  httpCode: number | null;
};

// What is remembered about one endpoint. The field names match SRS Section 4.1.
export type EndpointRecord = {
  name: string;
  status: Status;
  status_since: string;
  last_checked_at: string | null;
  response_time_ms: number | null;
  http_code: number | null;
  last_error: ErrorReason | null;
  consecutive_failures: number;
  checks_total: number;
  checks_failed: number;
  success_percent: number | null;
};

export type StatusChange = {
  name: string;
  previousStatus: Status;
  newStatus: Status;
  reason: ErrorReason | "check_passed";
};

export type OverallStatus = "UP" | "DEGRADED" | "DOWN" | "UNKNOWN";

// The whole /health report. The field names match SRS Section 4.1.
export type HealthReport = {
  status: OverallStatus;
  generated_at: string;
  endpoints: EndpointRecord[];
};
