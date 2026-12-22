// Skye subagent runner — recursive query() with fresh context (from runAgent.ts).
import type { Message } from "../schemas/message.js";
import type { CanUseToolFn, Tools } from "../tools/tool.js";
import type { ToolUseContext } from "./context.js";
import type { AgentDefinition } from "./agents.js";
import { query } from "./loop.js";
import { createClient } from "../api/model.js";
import { getFullSystemPrompt } from "../context/prompt.js";

export type RunAgentParams = { agent: AgentDefinition; prompt: string; toolUseContext: ToolUseContext; tools: Tools; canUseTool: CanUseToolFn; model: string; apiKey?: string; maxTurns?: number };

export async function* runAgent(params: RunAgentParams): AsyncGenerator<Message | { reason: string }> {
  const systemPrompt = await getFullSystemPrompt(params.tools as unknown as { name: string }[], params.agent.model ?? params.model, process.cwd());
  const agentPrompt = [...systemPrompt, `## Subagent: ${params.agent.name}\n${params.agent.prompt}`];
  const messages: Message[] = [{ type: "user", uuid: crypto.randomUUID(), timestamp: new Date().toISOString(), message: { role: "user", content: params.prompt } } as Message];
  const agentCtx: ToolUseContext = { ...params.toolUseContext, options: { ...params.toolUseContext.options, tools: params.tools, agentDefinitions: { activeAgents: [params.agent], allAgents: [] } }, messages };
  const client = createClient(params.apiKey);
  yield* query({ messages, systemPrompt: agentPrompt, userContext: {}, canUseTool: params.canUseTool, toolUseContext: agentCtx, model: params.agent.model ?? params.model, maxTurns: params.maxTurns ?? 10, client });
}
