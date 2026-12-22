// Skye plugin registry — skills/agents/hooks/MCP (from plugins/* + utils/plugins, trimmed).
import type { Skill } from "../skills/loader.js";
import type { AgentDefinition } from "../agent/agents.js";
import type { HooksSettings } from "../schemas/hooks.js";
import type { McpServerConfig } from "../tools/mcp.js";

export type SkyePlugin = { name: string; version?: string; skills: Skill[]; agents: AgentDefinition[]; hooks: HooksSettings; mcpServers: McpServerConfig[]; enabled: boolean };
const plugins = new Map<string, SkyePlugin>();
export function registerPlugin(p: SkyePlugin): void { plugins.set(`${p.name}`, p); }
export function getBuiltinPlugins(): SkyePlugin[] { return [...plugins.values()]; }
export function getPluginSkills(): Skill[] { return getBuiltinPlugins().filter((p) => p.enabled).flatMap((p) => p.skills); }
export function getPluginAgents(): AgentDefinition[] { return getBuiltinPlugins().filter((p) => p.enabled).flatMap((p) => p.agents); }
export function getPluginHooks(): HooksSettings { const out: Record<string, unknown> = {}; for (const p of getBuiltinPlugins().filter((p) => p.enabled)) { for (const ev of Object.keys(p.hooks)) { const list = (out[ev] as unknown[] | undefined) ?? []; list.push(...(p.hooks as Record<string, unknown[]>)[ev]!); out[ev] = list; } } return out as HooksSettings; }
export function getPluginMcpServers(): McpServerConfig[] { return getBuiltinPlugins().filter((p) => p.enabled).flatMap((p) => p.mcpServers); }
// Plugin auth policy: only admin-trusted sources load; plugin-only mode restricts tools (from utils/plugins trust policy).
export function isSourceAdminTrusted(source: string): boolean { return ["builtin", "local"].includes(source); }
export function isRestrictedToPluginOnly(): boolean { return process.env.SKYE_PLUGIN_ONLY === "1"; }
