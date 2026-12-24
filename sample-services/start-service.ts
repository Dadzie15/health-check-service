// Shared helper: starts one small web service that answers GET /health.
import express from "express";

export function startService(name: string, port: number): void {
  const app = express();
  app.disable("x-powered-by");

  app.get("/health", (_req, res) => {
    res.json({ name, status: "ok" });
  });

  app.listen(port, (error) => {
    if (error) {
      if ("code" in error && error.code === "EADDRINUSE") {
        console.error(`${name} could not start: port ${port} is already in use.`);
        process.exit(1);
      }
      throw error;
    }
    console.log(`${name} is running on http://localhost:${port}/health`);
  });
}
