// Skye model client — wraps vendor SDK (SDK use is fine; prompts carry no vendor branding).
import Anthropic from "@anthropic-ai/sdk";
import { randomUUID } from "node:crypto";
import type { Message } from "../schemas/message.js";

export type ModelOptions = { model: string; systemPrompt: string[]; messages: Message[]; tools: unknown[]; signal: AbortSignal; maxTokens?: number };
export function createClient(apiKey?: string): Anthropic { return new Anthropic({ apiKey: apiKey ?? process.env.ANTHROPIC_API_KEY }); }
export async function* streamModel(client: Anthropic, opts: ModelOptions): AsyncGenerator<Message> {
  const stream = client.messages.stream({ model: opts.model, max_tokens: opts.maxTokens ?? 8192, system: opts.systemPrompt.join("\n\n"), messages: opts.messages.filter((m) => m.type === "user" || m.type === "assistant").map((m) => ({ role: m.type === "assistant" ? "assistant" : "user" as const, content: JSON.stringify((m as { message: { content: unknown } }).message.content) })), tools: opts.tools as never });
  for await (const event of stream) {
    if (event.type === "message_stop") {
      const final = await stream.finalMessage();
      const msg = final as unknown as { id: string; content: unknown[]; model?: string; stop_reason?: string | null; usage?: Record<string, number> };
      yield { type: "assistant", uuid: randomUUID(), timestamp: new Date().toISOString(), message: { id: msg.id, role: "assistant", content: msg.content as never, model: msg.model, stop_reason: msg.stop_reason, usage: msg.usage } } as Message;
    }
  }
}
