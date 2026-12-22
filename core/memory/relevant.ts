// Skye relevant-memory selection — manifest + model pick via the provider bridge (vendor-free prompt).
import { randomUUID } from "node:crypto";
import { scanMemoryFiles, formatMemoryManifest, MEMORY_SYSTEM_PROMPT, type MemoryHeader } from "./memdir.js";
import { resolveModelProvider } from "../api/provider/registry.js";
import type { Settings } from "../services/settings.js";
import type { Message, AssistantMessage } from "../schemas/message.js";

export type RelevantMemory = { path: string; mtimeMs: number };

export async function findRelevantMemories(query: string, memoryDir: string, signal: AbortSignal, settings: Settings): Promise<RelevantMemory[]> {
  const memories: MemoryHeader[] = await scanMemoryFiles(memoryDir, signal);
  if (!memories.length) return [];
  let resolved: ReturnType<typeof resolveModelProvider>;
  try {
    resolved = resolveModelProvider(settings);
  } catch {
    return []; // No model configured — skip model-based recall (configuration error surfaces on chat, not here).
  }
  try {
    const messages: Message[] = [{ type: "user", uuid: randomUUID(), timestamp: new Date().toISOString(), message: { role: "user", content: `Query: ${query}\n\n${formatMemoryManifest(memories)}` } } as Message];
    let final: AssistantMessage | undefined;
    for await (const event of resolved.provider.stream({ model: resolved.model, system: [MEMORY_SYSTEM_PROMPT], messages, tools: [], signal }, resolved.config)) {
      if (event.type === "message") final = event.message;
    }
    if (!final) return [];
    const text = (final.message.content as unknown as { type: string; text?: string }[]).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
    const parsed = JSON.parse(text) as { selected_memories?: string[] };
    const byName = new Map(memories.map((m) => [m.filename, m]));
    return (parsed.selected_memories ?? []).map((f) => byName.get(f)).filter((m): m is MemoryHeader => !!m).slice(0, 5).map((m) => ({ path: m.filePath, mtimeMs: m.mtimeMs }));
  } catch {
    return [];
  }
}
