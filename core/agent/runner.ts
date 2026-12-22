// Skye subagent runner — recursive query() with fresh context (from runAgent.ts).
import type { Message, StreamEvent } from "../schemas/message.js";
import type { CanUseToolFn, Tools } from "../tools/tool.js";
import type { ToolUseContext } from "./context.js";
import type { AgentDefinition } from "./agents.js";
import { query, type Terminal } from "./loop.js";
import { resolveModelProvider } from "../api/provider/registry.js";
import { getSettings } from "../services/settings.js";
import { getFullSystemPrompt } from "../context/prompt.js";

export type RunAgentParams = { agent: AgentDefinition; prompt: string; toolUseContext: ToolUseContext; tools: Tools; canUseTool: CanUseToolFn; model?: string; maxTurns?: number; cwd?: string };

export async function* runAgent(params: RunAgentParams): AsyncGenerator<Message | StreamEvent | Terminal> {
  const cwd = params.cwd ?? process.cwd();
  const settings = await getSettings(cwd);
  const effectiveModel = params.agent.model ?? params.model;
  const resolved = resolveModelProvider(effectiveModel ? { ...settings, model: effectiveModel } : settings);
  const systemPrompt = await getFullSystemPrompt(params.tools as unknown as { name: string }[], resolved.model, cwd);
  const agentPrompt = [...systemPrompt, `## Subagent: ${params.agent.name}\n${params.agent.prompt}`];
  const messages: Message[] = [{ type: "user", uuid: crypto.randomUUID(), timestamp: new Date().toISOString(), message: { role: "user", content: params.prompt } } as Message];
  const agentCtx: ToolUseContext = { ...params.toolUseContext, options: { ...params.toolUseContext.options, tools: params.tools, agentDefinitions: { activeAgents: [params.agent], allAgents: [] } }, messages };
  yield* query({ messages, systemPrompt: agentPrompt, canUseTool: params.canUseTool, toolUseContext: agentCtx, model: resolved.model, maxTurns: params.maxTurns ?? 10, provider: resolved.provider, providerConfig: resolved.config, hooks: {} });
}
