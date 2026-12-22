// Skye relevant-memory selection — manifest + model pick (vendor-free prompt).
import { scanMemoryFiles, formatMemoryManifest, MEMORY_SYSTEM_PROMPT, type MemoryHeader } from "./memdir.js";
import { createClient } from "../api/model.js";

export type RelevantMemory = { path: string; mtimeMs: number };
export async function findRelevantMemories(query: string, memoryDir: string, signal: AbortSignal, apiKey?: string): Promise<RelevantMemory[]> {
  const memories: MemoryHeader[] = await scanMemoryFiles(memoryDir, signal);
  if (!memories.length) return [];
  try {
    const client = createClient(apiKey);
    const res = await client.messages.create({ model: process.env.SKYE_MODEL ?? "claude-sonnet-4-5", max_tokens: 256, system: MEMORY_SYSTEM_PROMPT, messages: [{ role: "user", content: `Query: ${query}\n\n${formatMemoryManifest(memories)}` }] });
    const text = (res.content[0] as { text?: string })?.text ?? "";
    const parsed = JSON.parse(text) as { selected_memories?: string[] };
    const byName = new Map(memories.map((m) => [m.filename, m]));
    return (parsed.selected_memories ?? []).map((f) => byName.get(f)).filter((m): m is MemoryHeader => !!m).slice(0, 5).map((m) => ({ path: m.filePath, mtimeMs: m.mtimeMs }));
  } catch { return []; }
}
