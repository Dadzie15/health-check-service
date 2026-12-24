import express from "express";

// Builds the web app without starting it, so tests can use it too.
export function createApp() {
  const app = express();
  app.disable("x-powered-by");

  // The GET /health route will be added here.

  return app;
}
