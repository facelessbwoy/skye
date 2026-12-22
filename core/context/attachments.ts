// Skye attachments — per-turn injected context (memory, queue, hooks).
import type { Message } from "../schemas/message.js";
import { scanMemoryFiles, formatMemoryManifest, type MemoryHeader } from "../memory/memdir.js";

export type Attachment = { type: string; content: string };
export async function getAttachmentMessages(opts: { memoryDir: string; queued: string[]; hookResults: string[] }): Promise<Message[]> {
  const out: Message[] = [];
  const push = (content: string) => out.push({ type: "attachment", uuid: crypto.randomUUID(), timestamp: new Date().toISOString(), attachment: { content } } as Message);
  for (const q of opts.queued) push(`Queued: ${q}`);
  for (const h of opts.hookResults) push(`Hook: ${h}`);
  const memories: MemoryHeader[] = await scanMemoryFiles(opts.memoryDir);
  if (memories.length) push(`Available memories:\n${formatMemoryManifest(memories)}`);
  return out;
}
export function filterDuplicateMemoryAttachments(messages: Message[], seen: Set<string>): Message[] {
  return messages.filter((m) => { const c = JSON.stringify((m as { attachment?: unknown }).attachment ?? ""); if (seen.has(c)) return false; seen.add(c); return true; });
}
