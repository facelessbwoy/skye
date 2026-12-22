// Skye query loop — tight loop: compact → stream → hooks → permissions → tools → repeat.
// Mirrors source queryLoop ordering: tool-result budget → microcompact → autocompact → model → tools.
import type { Message, AssistantMessage, StreamEvent } from "../schemas/message.js";
import { findToolByName, type CanUseToolFn, type Tools } from "../tools/tool.js";
import type { ToolUseContext } from "./context.js";
import { buildToolSpecs } from "../api/model.js";
import type { ProviderDefinition, ProviderConfig } from "../api/provider/types.js";
import { executePreToolHooks, executePostToolHooks, executeHooks } from "../plugins/hooks.js";
import { autoCompactIfNeeded, microcompactMessages } from "../context/compact.js";
import type { HooksSettings } from "../schemas/hooks.js";

export type QueryParams = {
  messages: Message[];
  systemPrompt: string[];
  canUseTool: CanUseToolFn;
  toolUseContext: ToolUseContext;
  model: string;
  maxTurns?: number;
  provider: ProviderDefinition;
  providerConfig: ProviderConfig;
  hooks: HooksSettings;
  tokenBudget?: number;
  onUsage?: (usage: { inputTokens: number; outputTokens: number }) => void;
};
export type Terminal = { reason: string };
export type QueryEvent = Message | StreamEvent | Terminal;

function toolResultMessage(toolUseId: string, content: string, isError = false): Message {
  return { type: "user", uuid: crypto.randomUUID(), timestamp: new Date().toISOString(), message: { role: "user", content: [{ type: "tool_result", tool_use_id: toolUseId, content, is_error: isError }] } } as Message;
}
function truncateToBudget(content: string, maxChars: number): string {
  if (content.length <= maxChars) return content;
  return content.slice(0, maxChars) + `\n\n[truncated at ${maxChars} chars]`;
}

export async function* query(params: QueryParams): AsyncGenerator<QueryEvent, Terminal> {
  let messages = [...params.messages];
  let turn = 0;
  let totalInput = 0;
  let totalOutput = 0;
  const maxTurns = params.maxTurns ?? 20;
  const toolSpecs = await buildToolSpecs(params.toolUseContext.options.tools as Tools);
  while (true) {
    turn++;
    if (params.toolUseContext.abortController.signal.aborted) return { reason: "aborted" };
    if (turn > maxTurns) return { reason: "max_turns" };
    if (params.tokenBudget && totalInput + totalOutput >= params.tokenBudget) return { reason: "token_budget" };

    // Context hygiene before every model call (source ordering: microcompact → autocompact).
    messages = await microcompactMessages(messages);
    const compaction = await autoCompactIfNeeded(messages);
    if (compaction.compacted) {
      messages = compaction.messages;
      yield { type: "compacted", messageCount: messages.length } as StreamEvent;
    }

    const assistantMessages: AssistantMessage[] = [];
    const toolUseBlocks: { id: string; name: string; input: Record<string, unknown> }[] = [];
    try {
      for await (const event of params.provider.stream(
        { model: params.model, system: params.systemPrompt, messages, tools: toolSpecs, signal: params.toolUseContext.abortController.signal },
        params.providerConfig,
      )) {
        if (event.type === "text_delta") { yield { type: "text_delta", text: event.text } as StreamEvent; continue; }
        const msg = event.message as AssistantMessage;
        yield msg;
        assistantMessages.push(msg);
        const usage = (msg.message as { usage?: Record<string, number> }).usage;
        if (usage) {
          totalInput += usage.input_tokens ?? 0;
          totalOutput += usage.output_tokens ?? 0;
          params.onUsage?.({ inputTokens: usage.input_tokens ?? 0, outputTokens: usage.output_tokens ?? 0 });
        }
        for (const b of msg.message.content as unknown as { type: string; id?: string; name?: string; input?: Record<string, unknown> }[]) {
          if (b.type === "tool_use" && b.id && b.name) toolUseBlocks.push({ id: b.id, name: b.name, input: b.input ?? {} });
        }
      }
    } catch (e) {
      if (params.toolUseContext.abortController.signal.aborted) return { reason: "aborted" };
      yield { type: "error", error: String(e) } as StreamEvent;
      return { reason: "api_error" };
    }

    if (toolUseBlocks.length === 0) {
      // Stop hooks run when the model finishes without tool calls (source: query/stopHooks.ts).
      const stopResults = await executeHooks(params.hooks, "Stop", { reason: "completed", turns: turn });
      const stopErr = stopResults.find((r) => r.blockingError);
      if (stopErr) yield { type: "hook_warning", hook: "Stop", error: stopErr.blockingError } as StreamEvent;
      return { reason: "completed" };
    }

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
        resultContent = truncateToBudget(String(result.content), tool.maxResultSizeChars);
        let blockParam = tool.mapToolResultToToolResultBlockParam(result.isError ? resultContent : result.content, block.id);
        if (typeof blockParam.content === "string" && blockParam.content.length > tool.maxResultSizeChars) {
          blockParam = { ...blockParam, content: truncateToBudget(blockParam.content, tool.maxResultSizeChars) };
        }
        if (result.isError) { toolResults.push(blockParam as unknown as Message); continue; }
        toolResults.push({ type: "user", uuid: crypto.randomUUID(), timestamp: new Date().toISOString(), message: { role: "user", content: [blockParam] } } as Message);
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
