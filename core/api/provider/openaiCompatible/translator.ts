// OpenAI-compatible request/response translation (Chat Completions wire format).
import type { Message, AssistantMessage, ContentBlock } from "../../../schemas/message.js";
import type { SkyeModelRequest, ToolSpec } from "../types.js";

export type OpenAIToolCallAcc = { index: number; id?: string; name?: string; args: string };
export type OpenAIUsage = { prompt_tokens?: number; completion_tokens?: number };

export type OpenAIMessage =
  | { role: "system" | "user" | "assistant"; content: string | null; tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[] }
  | { role: "tool"; tool_call_id: string; content: string };

export function toOpenAIMessages(messages: Message[]): OpenAIMessage[] {
  const out: OpenAIMessage[] = [];
  for (const m of messages) {
    if (m.type === "attachment") {
      const text = (m as { attachment?: { content?: string } }).attachment?.content ?? "";
      out.push({ role: "user", content: text });
      continue;
    }
    if (m.type !== "user" && m.type !== "assistant") continue;
    const content = (m as { message: { content: unknown } }).message.content;
    if (m.type === "user") {
      if (typeof content === "string") { out.push({ role: "user", content }); continue; }
      for (const b of content as ContentBlock[]) {
        if (b.type === "text") out.push({ role: "user", content: (b as { text: string }).text });
        else if (b.type === "tool_result") {
          const r = b as { tool_use_id: string; content?: unknown };
          out.push({ role: "tool", tool_call_id: r.tool_use_id, content: typeof r.content === "string" ? r.content : JSON.stringify(r.content ?? "") });
        }
      }
      continue;
    }
    // assistant: text + tool_use → one message with tool_calls
    const blocks = content as ContentBlock[];
    const text = blocks.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("\n");
    const calls = blocks.filter((b) => b.type === "tool_use").map((b) => {
      const t = b as { id: string; name: string; input: unknown };
      return { id: t.id, type: "function" as const, function: { name: t.name, arguments: JSON.stringify(t.input ?? {}) } };
    });
    if (calls.length) out.push({ role: "assistant", content: text || null, tool_calls: calls });
    else if (text) out.push({ role: "assistant", content: text });
  }
  return out;
}

export function toOpenAITools(tools: ToolSpec[]): { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } }[] {
  return tools.map((t) => ({ type: "function" as const, function: { name: t.name, description: t.description, parameters: t.inputSchema } }));
}

export function buildOpenAIAssistantMessage(opts: {
  id?: string; model?: string; text: string[]; calls: OpenAIToolCallAcc[]; finishReason?: string | null; usage?: OpenAIUsage;
}): AssistantMessage {
  const blocks: ContentBlock[] = [];
  const text = opts.text.join("");
  if (text) blocks.push({ type: "text", text });
  for (const c of [...opts.calls].sort((a, b) => a.index - b.index)) {
    let input: unknown = {};
    try { input = c.args ? JSON.parse(c.args) : {}; } catch { input = { _raw: c.args }; }
    blocks.push({ type: "tool_use", id: c.id ?? `call_${c.index}_${crypto.randomUUID().slice(0, 8)}`, name: c.name ?? "unknown", input: input as Record<string, unknown> });
  }
  const stopMap: Record<string, string> = { tool_calls: "tool_use", length: "max_tokens", stop: "end_turn", content_filter: "end_turn" };
  return {
    type: "assistant",
    uuid: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    message: {
      id: opts.id ?? `msg_${crypto.randomUUID()}`,
      role: "assistant",
      content: blocks as never,
      model: opts.model,
      stop_reason: opts.finishReason ? (stopMap[opts.finishReason] ?? "end_turn") : null,
      usage: {
        input_tokens: opts.usage?.prompt_tokens ?? 0,
        output_tokens: opts.usage?.completion_tokens ?? 0,
      },
    },
  } as AssistantMessage;
}
