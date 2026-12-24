// Sends one check to one address and says how it went. It never throws.
import type { CheckResult } from "./health.types.js";

export async function checkEndpoint(url: string, timeoutMs: number): Promise<CheckResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = performance.now();

  try {
    const response = await fetch(url, { redirect: "manual", signal: controller.signal });
    const responseTimeMs = Math.round(performance.now() - startedAt);

    // Only the status matters, so drop the body to free the connection.
    response.body?.cancel().catch(() => {});

    // response.ok is true for a status from 200 to 299.
    return { error: response.ok ? null : "bad_status", responseTimeMs, httpCode: response.status };
  } catch {
    const error = controller.signal.aborted ? "timeout" : "connection_failed";
    return { error, responseTimeMs: null, httpCode: null };
  } finally {
    clearTimeout(timer);
  }
}
