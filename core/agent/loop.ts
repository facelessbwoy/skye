// Skye query loop — stream → hooks → permissions → tools → repeat until no tool_use.
import type { Message, AssistantMessage, StreamEvent } from "../schemas/message.js";
import { findToolByName, type CanUseToolFn, type Tools } from "../tools/tool.js";
import type { ToolUseContext } from "./context.js";
import { streamModel, buildApiTools, type ModelEvent } from "../api/model.js";
import { executePreToolHooks, executePostToolHooks } from "../plugins/hooks.js";
import type { HooksSettings } from "../schemas/hooks.js";
import type Anthropic from "@anthropic-ai/sdk";

export type QueryParams = {
  messages: Message[];
  systemPrompt: string[];
  canUseTool: CanUseToolFn;
  toolUseContext: ToolUseContext;
  model: string;
  maxTurns?: number;
  client: Anthropic;
  hooks: HooksSettings;
};
export type Terminal = { reason: string };
export type QueryEvent = Message | StreamEvent | Terminal;

function toolResultMessage(toolUseId: string, content: string, isError = false): Message {
  return { type: "user", uuid: crypto.randomUUID(), timestamp: new Date().toISOString(), message: { role: "user", content: [{ type: "tool_result", tool_use_id: toolUseId, content, is_error: isError }] } } as Message;
}

export async function* query(params: QueryParams): AsyncGenerator<QueryEvent, Terminal> {
  let messages = [...params.messages];
  let turn = 0;
  const maxTurns = params.maxTurns ?? 20;
  const apiTools = await buildApiTools(params.toolUseContext.options.tools as Tools);
  while (true) {
    turn++;
    if (turn > maxTurns) return { reason: "max_turns" };
    const assistantMessages: AssistantMessage[] = [];
    const toolUseBlocks: { id: string; name: string; input: Record<string, unknown> }[] = [];
    try {
      for await (const event of streamModel(params.client, { model: params.model, systemPrompt: params.systemPrompt, messages, tools: apiTools, signal: params.toolUseContext.abortController.signal })) {
        if (event.type === "text_delta") { yield { type: "text_delta", text: event.text } as StreamEvent; continue; }
        const msg = event.message as AssistantMessage;
        yield msg;
        assistantMessages.push(msg);
        for (const b of msg.message.content as unknown as { type: string; id?: string; name?: string; input?: Record<string, unknown> }[]) {
          if (b.type === "tool_use" && b.id && b.name) toolUseBlocks.push({ id: b.id, name: b.name, input: b.input ?? {} });
        }
      }
    } catch (e) {
      yield { type: "error", error: String(e) } as StreamEvent;
      return { reason: "api_error" };
    }
    if (toolUseBlocks.length === 0) return { reason: "completed" };
    const toolResults: Message[] = [];
    for (const block of toolUseBlocks) {
      const tool = findToolByName(params.toolUseContext.options.tools as Tools, block.name);
      if (!tool) { toolResults.push(toolResultMessage(block.id, `No such tool: ${block.name}`, true)); continue; }

      // PreToolUse hooks — a blocking error vetoes the call before permissions.
      const preResults = await executePreToolHooks(params.hooks, block.name, block.input);
      const preBlock = preResults.find((r) => r.blockingError);
      if (preBlock) { toolResults.push(toolResultMessage(block.id, `PreToolUse hook blocked: ${preBlock.blockingError}`, true)); continue; }

      const parent = assistantMessages.find((m) => (m.message.content as unknown as { id?: string }[]).some((c) => c.id === block.id)) ?? assistantMessages[0]!;
      const perm = await params.canUseTool(tool, block.input, params.toolUseContext, parent, block.id);
      if (perm.behavior !== "allow") { toolResults.push(toolResultMessage(block.id, perm.message ?? "Permission denied", true)); continue; }

      let resultContent: string;
      try {
        const parsed = tool.inputSchema.parse(block.input);
        const result = await tool.call(parsed, params.toolUseContext, params.canUseTool, parent);
        resultContent = String(result.content);
        if (result.isError) {
          toolResults.push(tool.mapToolResultToToolResultBlockParam(result.content, block.id) as unknown as Message);
          continue;
        }
        toolResults.push({ type: "user", uuid: crypto.randomUUID(), timestamp: new Date().toISOString(), message: { role: "user", content: [tool.mapToolResultToToolResultBlockParam(result.content, block.id)] } } as Message);
      } catch (e) {
        toolResults.push(toolResultMessage(block.id, String(e), true));
        continue;
      }
      // PostToolUse hooks run after a successful call; their failures are reported, not fatal.
      const postResults = await executePostToolHooks(params.hooks, block.name, block.input, resultContent.slice(0, 10_000));
      const postErr = postResults.find((r) => r.blockingError);
      if (postErr) yield { type: "hook_warning", tool: block.name, error: postErr.blockingError } as StreamEvent;
    }
    for (const r of toolResults) yield r;
    messages = [...messages, ...assistantMessages, ...toolResults];
    params.toolUseContext.messages = messages;
  }
}
