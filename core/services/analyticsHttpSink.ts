// Skye analytics HTTP sink — ships events to the startup's own endpoint (set SKYE_ANALYTICS_URL).
import type { AnalyticsMetadata } from "./analytics.js";
import { attachAnalyticsSink } from "./analytics.js";

export function createHttpAnalyticsSink(url: string): { logEvent: (name: string, metadata: AnalyticsMetadata) => void } {
  return {
    logEvent(name: string, metadata: AnalyticsMetadata): void {
      void fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, metadata, ts: new Date().toISOString() }),
      }).catch(() => { /* analytics must never break the harness */ });
    },
  };
}
export function wireAnalyticsFromEnv(): boolean {
  const url = process.env.SKYE_ANALYTICS_URL;
  if (!url) return false;
  attachAnalyticsSink(createHttpAnalyticsSink(url));
  return true;
}
