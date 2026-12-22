// Skye model client — real streaming against the vendor SDK.
// SDK use is allowed; no vendor names appear in prompts, memory, or branding.
import Anthropic from "@anthropic-ai/sdk";
import type { Message, AssistantMessage, StreamEvent } from "../schemas/message.js";
import type { Tools } from "../tools/tool.js";
import { zodToJsonSchema } from "../utils/zodToJsonSchema.js";

export type ModelEvent = { type: "text_delta"; text: string } | { type: "message"; message: Message };
export type ModelOptions = { model: string; systemPrompt: string[]; messages: Message[]; tools: Anthropic.Tool[]; signal: AbortSignal; maxTokens?: number };

export function createClient(apiKey?: string): Anthropic {
  const key = apiKey ?? process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("Missing API key: set ANTHROPIC_API_KEY (SDK credential, not used in prompts).");
  return new Anthropic({ apiKey: key });
}

export async function buildApiTools(tools: Tools): Promise<Anthropic.Tool[]> {
  return Promise.all(tools.map(async (t) => ({
    name: t.name,
    description: await t.description({} as never, { isNonInteractiveSession: true }),
    input_schema: (t.inputJsonSchema ?? zodToJsonSchema(t.inputSchema)) as Anthropic.Tool.InputSchema,
  })));
}

type ApiMessage = { role: "user" | "assistant"; content: string | unknown[] };
export function toApiMessages(messages: Message[]): ApiMessage[] {
  const out: ApiMessage[] = [];
  const push = (role: ApiMessage["role"], content: string | unknown[]) => {
    const last = out[out.length - 1];
    if (last && last.role === role) {
      const a = typeof last.content === "string" ? [{ type: "text", text: last.content }] : last.content as unknown[];
      const b = typeof content === "string" ? [{ type: "text", text: content }] : content;
      last.content = [...a, ...b];
      return;
    }
    out.push({ role, content });
  };
  for (const m of messages) {
    if (m.type === "user") push("user", m.message.content as string | unknown[]);
    else if (m.type === "assistant") push("assistant", m.message.content as unknown[]);
    else if (m.type === "attachment") push("user", String((m as { attachment?: { content?: string } }).attachment?.content ?? ""));
  }
  return out;
}

export async function* streamModel(client: Anthropic, opts: ModelOptions): AsyncGenerator<ModelEvent> {
  // Prompt caching: one stable cache_control marker on the system block (source: exactly one marker per request).
  const systemBlock: Anthropic.TextBlockParam[] = [{ type: "text", text: opts.systemPrompt.join("\n\n"), cache_control: { type: "ephemeral" } }];
  const stream = client.messages.stream(
    { model: opts.model, max_tokens: opts.maxTokens ?? 8192, system: systemBlock, messages: toApiMessages(opts.messages) as Anthropic.MessageParam[], tools: opts.tools },
    { signal: opts.signal },
  );
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      yield { type: "text_delta", text: event.delta.text };
    }
  }
  const final = await stream.finalMessage();
  const msg = final as unknown as { id: string; content: unknown[]; model?: string; stop_reason?: string | null; usage?: Record<string, number> };
  yield { type: "message", message: { type: "assistant", uuid: crypto.randomUUID(), timestamp: new Date().toISOString(), message: { id: msg.id, role: "assistant", content: msg.content as never, model: msg.model, stop_reason: msg.stop_reason, usage: msg.usage } } as AssistantMessage };
  void (null as StreamEvent | null);
}
