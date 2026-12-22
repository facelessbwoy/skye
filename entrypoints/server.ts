import "../core/shims/macro-polyfill.js";
import "../core/shims/bun-polyfill.js";
import { createSkyeServer } from "../core/server/server.js";
import { wireAnalyticsFromEnv } from "../core/services/analyticsHttpSink.js";

wireAnalyticsFromEnv();
const { listen } = createSkyeServer();
await listen();
console.log("Skye listening");
