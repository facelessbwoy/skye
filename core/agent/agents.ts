// Skye agent definitions — built-in + .skye/agents/*.md (from tools/AgentTool/loadAgentsDir.ts).
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseFrontmatter } from "../skills/loader.js";

export type AgentDefinition = { name: string; description: string; prompt: string; source: "builtin" | "custom" | "plugin"; model?: string; mcpServers?: string[]; tools?: string[] };

export const BUILTIN_AGENTS: AgentDefinition[] = [
  { name: "general-purpose", description: "Research complex questions and execute multi-step tasks", prompt: "You are a general-purpose Skye subagent. Complete the task fully.", source: "builtin" },
  { name: "explore", description: "Read-only codebase exploration agent", prompt: "You are a read-only Skye explorer. Locate code; do not modify files.", source: "builtin" },
  { name: "plan", description: "Designs implementation plans", prompt: "You are a Skye planning agent. Produce a step-by-step implementation plan.", source: "builtin" },
];

export async function loadCustomAgents(cwd: string): Promise<AgentDefinition[]> {
  const out: AgentDefinition[] = [];
  try {
    for (const f of await readdir(join(cwd, ".skye", "agents"))) {
      if (!f.endsWith(".md")) continue;
      try { const raw = await readFile(join(cwd, ".skye", "agents", f), "utf8"); const { frontmatter, content } = parseFrontmatter(raw); out.push({ name: frontmatter.name ?? f.replace(/\.md$/, ""), description: frontmatter.description ?? "", prompt: content.trim(), source: "custom", model: frontmatter.model }); } catch {}
    }
  } catch {}
  return out;
}
export async function loadAllAgents(cwd: string): Promise<AgentDefinition[]> { return [...BUILTIN_AGENTS, ...(await loadCustomAgents(cwd))]; }
export function findAgent(agents: AgentDefinition[], name: string): AgentDefinition | undefined { return agents.find((a) => a.name === name); }
