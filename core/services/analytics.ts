// Skye analytics — sink interface only (new startups implement AnalyticsSink).
export type AnalyticsMetadata = Record<string, string | number | boolean>;
export type AnalyticsSink = { logEvent: (name: string, metadata: AnalyticsMetadata) => void | Promise<void> };
let sink: AnalyticsSink | null = null;
export function attachAnalyticsSink(s: AnalyticsSink): void { sink = s; }
export function logEvent(name: string, metadata: AnalyticsMetadata = {}): void { void sink?.logEvent(name, metadata); }
export function isAnalyticsDisabled(): boolean { return process.env.SKYE_ANALYTICS === "off"; }
