// Skye feature flags — static/env (replaces GrowthBook/Statsig).
export function getFeatureValue(name: string, fallback = false): boolean {
  const v = process.env[`SKYE_FLAG_${name.toUpperCase()}`];
  if (v === undefined) return fallback;
  return v === "1" || v === "true";
}
export function isStreamingToolExecutionEnabled(): boolean { return getFeatureValue("STREAMING_TOOL_EXECUTION", true); }
