// Sample service A: runs on its own, so it can be stopped on its own.
import { startService } from "./start-service.js";

startService("service-a", 3001);
