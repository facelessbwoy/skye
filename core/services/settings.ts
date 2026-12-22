// Skye settings — JSON file at .skye/settings.json (production config surface).
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import type { PermissionRule } from "../agent/context.js";
import type { HooksSettings } from "../schemas/hooks.js";
import type { PermissionMode } from "../permissions/engine.js";

export type ProviderSettings = { baseUrl?: string; apiKeyEnv?: string };
export type Settings = {
  model?: string;
  provider?: string;
  providers?: Record<string, ProviderSettings>;
  permissionMode?: PermissionMode;
  language?: string;
  tokenBudget?: number;
  allowRules?: PermissionRule[];
  denyRules?: PermissionRule[];
  askRules?: PermissionRule[];
  hooks?: HooksSettings;
  [k: string]: unknown;
};
export function getSettingsPath(cwd: string): string { return join(cwd, ".skye", "settings.json"); }
export async function getSettings(cwd: string): Promise<Settings> {
  try { return JSON.parse(await readFile(getSettingsPath(cwd), "utf8")) as Settings; } catch { return {}; }
}
export async function updateSettings(cwd: string, patch: Settings): Promise<void> {
  const p = getSettingsPath(cwd);
  const cur = await getSettings(cwd);
  await mkdir(dirname(p), { recursive: true });
  await writeFile(p, JSON.stringify({ ...cur, ...patch }, null, 2), "utf8");
}
