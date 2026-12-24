// Remembers the latest results of each endpoint and decides if it is UP or DOWN.
import type { Endpoint } from "../config/endpoints.js";
import type { CheckResult, EndpointRecord, Status, StatusChange } from "./health.types.js";

const FAILURES_BEFORE_DOWN = 2;

export type HealthStore = ReturnType<typeof createHealthStore>;

export function createHealthStore(endpoints: Endpoint[]) {
  const startedAt = new Date().toISOString();
  const records = endpoints.map((endpoint) => createRecord(endpoint.name, startedAt));

  // Saves one result. Returns the status change, or null when the status is the same.
  // Endpoints are found by position, because two of them could have the same name.
  function save(index: number, result: CheckResult): StatusChange | null {
    const record = records[index];
    if (!record) throw new RangeError(`There is no endpoint at position ${index}.`);

    const now = new Date().toISOString();
    const previousStatus = record.status;
    updateMetrics(record, result, now);

    const newStatus = nextStatus(record);
    if (newStatus === previousStatus) return null;

    record.status = newStatus;
    record.status_since = now;
    return { name: record.name, previousStatus, newStatus, reason: result.error ?? "check_passed" };
  }

  // Gives out copies, so other code cannot change the saved records.
  function getRecords(): EndpointRecord[] {
    return records.map((record) => ({ ...record }));
  }

  return { save, getRecords };
}

function createRecord(name: string, startedAt: string): EndpointRecord {
  return {
    name,
    status: "UNKNOWN",
    status_since: startedAt,
    last_checked_at: null,
    response_time_ms: null,
    http_code: null,
    last_error: null,
    consecutive_failures: 0,
    checks_total: 0,
    checks_failed: 0,
    success_percent: null,
  };
}

function updateMetrics(record: EndpointRecord, result: CheckResult, now: string): void {
  const failed = result.error !== null;

  record.last_checked_at = now;
  record.response_time_ms = result.responseTimeMs;
  record.http_code = result.httpCode;
  record.last_error = result.error;
  record.consecutive_failures = failed ? record.consecutive_failures + 1 : 0;
  record.checks_total += 1;
  if (failed) record.checks_failed += 1;
  record.success_percent = percentPassed(record.checks_total, record.checks_failed);
}

function nextStatus(record: EndpointRecord): Status {
  if (record.consecutive_failures === 0) return "UP";
  if (record.consecutive_failures >= FAILURES_BEFORE_DOWN) return "DOWN";
  return record.status;
}

// Rounded to one decimal place, for example 96.7.
function percentPassed(total: number, failed: number): number {
  return Math.round(((total - failed) / total) * 1000) / 10;
}
