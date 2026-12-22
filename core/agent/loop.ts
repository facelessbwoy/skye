// Skye query loop — simplified queryLoop: stream → tools → repeat until no tool_use.
import { randomUUID } from "node:crypto";
import type { Message, AssistantMessage } from "../schemas/message.js";
import { findToolByName, type CanUseToolFn, type Tools } from "../tools/tool.js";
import type { ToolUseContext } from "./context.js";
import { streamModel, type ModelOptions } from "../api/model.js";
import type Anthropic from "@anthropic-ai/sdk";

export type QueryParams = { messages: Message[]; systemPrompt: string[]; userContext: Record<string, string>; canUseTool: CanUseToolFn; toolUseContext: ToolUseContext; model: string; maxTurns?: number; client: Anthropic };
export type Terminal = { reason: string };

export async function* query(params: QueryParams): AsyncGenerator<Message | Terminal, Terminal> {
  let messages = [...params.messages];
  let turn = 0;
  const maxTurns = params.maxTurns ?? 20;
  while (true) {
    turn++;
    if (turn > maxTurns) return { reason: "max_turns" };
    const assistantMessages: AssistantMessage[] = [];
    const toolUseBlocks: { id: string; name: string; input: Record<string, unknown> }[] = [];
    const opts: ModelOptions = { model: params.model, systemPrompt: params.systemPrompt, messages, tools: params.toolUseContext.options.tools as unknown[], signal: params.toolUseContext.abortController.signal };
    for await (const msg of streamModel(params.client, opts)) {
      yield msg;
      if (msg.type === "assistant") {
        assistantMessages.push(msg as AssistantMessage);
        for (const b of (msg as AssistantMessage).message.content as unknown as { type: string; id?: string; name?: string; input?: Record<string, unknown> }[]) {
          if (b.type === "tool_use" && b.id && b.name) toolUseBlocks.push({ id: b.id, name: b.name, input: b.input ?? {} });
        }
      }
    }
    if (toolUseBlocks.length === 0) return { reason: "completed" };
    const toolResults: Message[] = [];
    for (const block of toolUseBlocks) {
      const tool = findToolByName(params.toolUseContext.options.tools as Tools, block.name);
      if (!tool) { toolResults.push({ type: "user", uuid: randomUUID(), timestamp: new Date().toISOString(), message: { role: "user", content: [{ type: "tool_result", tool_use_id: block.id, content: `Error: No such tool ${block.name}`, is_error: true }] } } as Message); continue; }
      const parent = assistantMessages.find((m) => (m.message.content as unknown as { id?: string }[]).some((c) => c.id === block.id)) ?? assistantMessages[0]!;
      const perm = await params.canUseTool(tool, block.input, params.toolUseContext, parent, block.id);
      if (perm.behavior !== "allow") { toolResults.push({ type: "user", uuid: randomUUID(), timestamp: new Date().toISOString(), message: { role: "user", content: [{ type: "tool_result", tool_use_id: block.id, content: perm.message ?? "Denied", is_error: true }] } } as Message); continue; }
      try {
        const parsed = tool.inputSchema.parse(block.input);
        const result = await tool.call(parsed, params.toolUseContext, params.canUseTool, parent);
        toolResults.push({ type: "user", uuid: randomUUID(), timestamp: new Date().toISOString(), message: { role: "user", content: [tool.mapToolResultToToolResultBlockParam(result.content, block.id)] } } as Message);
      } catch (e) {
        toolResults.push({ type: "user", uuid: randomUUID(), timestamp: new Date().toISOString(), message: { role: "user", content: [{ type: "tool_result", tool_use_id: block.id, content: String(e), is_error: true }] } } as Message);
      }
    }
    for (const r of toolResults) yield r;
    messages = [...messages, ...assistantMessages, ...toolResults];
    params.toolUseContext.messages = messages;
  }
}
