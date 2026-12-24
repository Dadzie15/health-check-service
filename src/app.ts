import express from "express";
import type { HealthStore } from "./health/health-store.js";
import { createHealthRoute } from "./routes/health.route.js";

// Builds the web app without starting it, so tests can use it too.
export function createApp(store: HealthStore) {
  const app = express();
  app.disable("x-powered-by");

  app.use(createHealthRoute(store));

  return app;
}
