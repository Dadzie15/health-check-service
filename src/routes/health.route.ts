// Answers GET /health with the saved results. It never starts a check.
import { Router } from "express";
import type { HealthStore } from "../health/health-store.js";
import type { HealthReport } from "../health/health.types.js";
import { getOverallStatus } from "../health/overall-status.js";

export function createHealthRoute(store: HealthStore): Router {
  const router = Router();

  // The HTTP code is always 200, because it only says that this app is running.
  router.get("/health", (_req, res) => {
    // Read once, so the overall status and the list always agree.
    const endpoints = store.getRecords();
    const report: HealthReport = {
      status: getOverallStatus(endpoints.map((endpoint) => endpoint.status)),
      generated_at: new Date().toISOString(),
      endpoints,
    };
    res.json(report);
  });

  return router;
}
