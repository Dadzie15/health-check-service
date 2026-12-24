// Sample service B: runs on its own, so it can be stopped on its own.
import { startService } from "./start-service.js";

startService("service-b", 3002);
