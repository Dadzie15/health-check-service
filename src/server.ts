import "dotenv/config";
import { createApp } from "./app.js";
import { ConfigError, loadConfig } from "./config/endpoints.js";
import { createHealthStore } from "./health/health-store.js";
import { startChecks } from "./health/scheduler.js";

const config = loadConfigOrExit();

// One store for both: the checks write the results and /health reads them.
const store = createHealthStore(config.endpoints);

createApp(store).listen(config.port, (error) => {
  if (error) throw error;
  console.log(`Health check service is running on http://localhost:${config.port}`);
  startChecks(config, store);
});

// Stops the app with a plain message when the settings are wrong.
function loadConfigOrExit() {
  try {
    return loadConfig(process.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    console.error(`The app did not start. Fix these settings:\n${error.message}`);
    process.exit(1);
  }
}
