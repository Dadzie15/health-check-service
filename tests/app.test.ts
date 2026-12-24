import type { AddressInfo } from "node:net";
import { expect, test } from "vitest";
import { createApp } from "../src/app.js";
import { createHealthStore } from "../src/health/health-store.js";

test("the app starts and answers 404 for an unknown page", async () => {
  const server = createApp(createHealthStore([])).listen(0);
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const { port } = server.address() as AddressInfo;

    const response = await fetch(`http://localhost:${port}/no-such-page`);

    expect(response.status).toBe(404);
  } finally {
    server.close();
  }
});
