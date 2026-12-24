// Sample service C: runs on its own, so it can be stopped on its own.
import { startService } from "./start-service.js";

startService("service-c", 3003);
