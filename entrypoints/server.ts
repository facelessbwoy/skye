import "../core/shims/macro-polyfill.js";
import "../core/shims/bun-polyfill.js";
import { createSkyeServer } from "../core/server/server.js";
import { wireAnalyticsFromEnv } from "../core/services/analyticsHttpSink.js";
// Source entrypoints call enableConfigs() before any config read (main.tsx:651, bridgeMain.ts:2043).
const { enableConfigs } = await import("../core/utils/config.js");
enableConfigs();

wireAnalyticsFromEnv();
const { listen } = createSkyeServer();
await listen();
console.log("Skye listening");
