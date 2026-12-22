// Skye tool registry — minimal Phase 1 set. Full set lands in Phase 3.
import { z } from "zod";
import { buildTool, type Tools } from "./tool.js";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const exec = promisify(execFile);

export const FileReadTool = buildTool({ name: "FileRead", inputSchema: z.object({ file_path: z.string() }), maxResultSizeChars: 100_000, isEnabled: () => true, isConcurrencySafe: () => true, isReadOnly: () => true, userFacingName: (i: any) => `Reading ${i.file_path ?? ""}`, toAutoClassifierInput: (i) => i.file_path, async call(args: any) { const content = await readFile(args.file_path, "utf8"); return { content }; }, async description() { return "Read a file."; }, async prompt() { return "Read file contents."; }, async checkPermissions() { return { behavior: "allow" as const }; }, mapToolResultToToolResultBlockParam(content, id) { return { type: "tool_result" as const, tool_use_id: id, content: String(content) }; } });
export const FileWriteTool = buildTool({ name: "FileWrite", inputSchema: z.object({ file_path: z.string(), content: z.string() }), maxResultSizeChars: 100_000, isEnabled: () => true, isConcurrencySafe: () => false, isReadOnly: () => false, userFacingName: (i: any) => `Writing ${i.file_path ?? ""}`, toAutoClassifierInput: (i) => i.file_path, async call(args: any) { await mkdir(dirname(args.file_path), { recursive: true }); await writeFile(args.file_path, args.content, "utf8"); return { content: `Wrote ${args.file_path}` }; }, async description() { return "Write a file."; }, async prompt() { return "Write file contents."; }, async checkPermissions() { return { behavior: "ask" as const, message: "File writes require approval" }; }, mapToolResultToToolResultBlockParam(content, id) { return { type: "tool_result" as const, tool_use_id: id, content: String(content) }; } });
export const BashTool = buildTool({ name: "Bash", inputSchema: z.object({ command: z.string(), description: z.string().optional() }), maxResultSizeChars: 100_000, isEnabled: () => true, isConcurrencySafe: () => false, isReadOnly: () => false, userFacingName: (i: any) => `Running ${i.command ?? ""}`, toAutoClassifierInput: (i) => i.command, async call(args: any) { const { stdout, stderr } = await exec("bash", ["-lc", args.command], { timeout: 120_000 }); return { content: stdout + stderr }; }, async description() { return "Run a shell command."; }, async prompt() { return "Execute shell commands."; }, async checkPermissions() { return { behavior: "ask" as const, message: "Shell commands require approval" }; }, mapToolResultToToolResultBlockParam(content, id) { return { type: "tool_result" as const, tool_use_id: id, content: String(content) }; } });

export function getAllBaseTools(): Tools { return [FileReadTool, FileWriteTool, BashTool]; }
export function getTools(): Tools { return getAllBaseTools().filter((t) => t.isEnabled()); }
export function assembleToolPool(mcpTools: Tools = []): Tools { const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name); const seen = new Set<string>(); const out: import("./tool.js").Tool[] = []; for (const t of [...getTools()].sort(byName).concat([...mcpTools].sort(byName))) { if (!seen.has(t.name)) { seen.add(t.name); out.push(t); } } return out; }

import { loadAllAgents, findAgent } from "../agent/agents.js";
import { runAgent } from "../agent/runner.js";
import { hasPermissionsToUseTool } from "../permissions/engine.js";
import { assembleToolPool as basePool } from "./registry.js";

export const AgentTool = buildTool({ name: "Agent", inputSchema: z.object({ prompt: z.string(), subagent_type: z.string().default("general-purpose") }), maxResultSizeChars: 100_000, isEnabled: () => true, isConcurrencySafe: () => false, isReadOnly: () => false, userFacingName: (i: any) => `Agent(${i?.subagent_type ?? "?"})`, toAutoClassifierInput: (i: any) => i?.prompt, async call(args: any, context: any) {
  const agents = await loadAllAgents(process.cwd());
  const agent = findAgent(agents, args.subagent_type) ?? agents[0]!;
  const parts: string[] = [];
  for await (const ev of runAgent({ agent, prompt: String(args.prompt), toolUseContext: context, tools: basePool(), canUseTool: hasPermissionsToUseTool, model: context.options.mainLoopModel })) { if ((ev as any).message?.content) for (const b of (ev as any).message.content) if (b.type === "text") parts.push(b.text); }
  return { content: parts.join("\n") };
}, async description() { return "Run a subagent with a focused prompt."; }, async prompt() { return "Delegate to a subagent (general-purpose, explore, plan, or custom)."; }, async checkPermissions() { return { behavior: "ask" as const, message: "Subagent runs require approval" }; }, mapToolResultToToolResultBlockParam(content, id) { return { type: "tool_result" as const, tool_use_id: id, content: String(content) }; } });
