// Skye compaction — auto + micro (simplified from services/compact/*).
import type { Message } from "../schemas/message.js";

export const AUTOCOMPACT_BUFFER_TOKENS = 13_000;
export function estimateTokens(messages: Message[]): number { return Math.ceil(JSON.stringify(messages).length / 4); }
export function shouldAutoCompact(messages: Message[], windowSize = 200_000): boolean { return estimateTokens(messages) > windowSize - AUTOCOMPACT_BUFFER_TOKENS; }
export function buildPostCompactMessages(summary: string, kept: Message[]): Message[] {
  return [{ type: "system", uuid: crypto.randomUUID(), timestamp: new Date().toISOString(), subtype: "compact_boundary", content: summary } as Message, ...kept];
}
export async function autoCompactIfNeeded(messages: Message[], windowSize = 200_000): Promise<{ compacted: boolean; messages: Message[] }> {
  if (!shouldAutoCompact(messages, windowSize)) return { compacted: false, messages };
  const tail = messages.slice(-10);
  return { compacted: true, messages: buildPostCompactMessages(`[Compacted ${messages.length} messages]`, tail) };
}
export async function microcompactMessages(messages: Message[]): Promise<Message[]> {
  return messages.map((m) => { if (m.type === "user") { const c = JSON.stringify((m as { message: { content: unknown } }).message.content); if (c.length > 50_000) return { ...m, message: { role: "user", content: "[Old tool result content cleared]" } } as Message; } return m; });
}
