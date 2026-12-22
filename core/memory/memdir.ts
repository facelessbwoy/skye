// Skye memory — vendor-free prompts. Entrypoint MEMORY.md, scan + relevance selection.
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
export const ENTRYPOINT_NAME = "MEMORY.md";
export const MAX_ENTRYPOINT_LINES = 200;
export const MAX_ENTRYPOINT_BYTES = 25_000;
export type MemoryHeader = { filePath: string; filename: string; description: string; mtimeMs: number };
export function getMemoryDir(projectRoot: string): string { return process.env.SKYE_MEMORY_DIR ?? join(projectRoot, ".skye", "memory"); }
export function truncateEntrypointContent(raw: string): { content: string; truncated: boolean } {
  const lines = raw.split("\n");
  if (lines.length <= MAX_ENTRYPOINT_LINES && raw.length <= MAX_ENTRYPOINT_BYTES) return { content: raw, truncated: false };
  return { content: lines.slice(0, MAX_ENTRYPOINT_LINES).join("\n"), truncated: true };
}
export async function loadMemoryPrompt(memoryDir: string): Promise<string | null> {
  try { const raw = await readFile(join(memoryDir, ENTRYPOINT_NAME), "utf8"); return `## Memory\n${truncateEntrypointContent(raw).content}`; } catch { return null; }
}
export async function scanMemoryFiles(memoryDir: string, signal?: AbortSignal): Promise<MemoryHeader[]> {
  try {
    const files = await readdir(memoryDir);
    const out: MemoryHeader[] = [];
    for (const f of files) {
      if (signal?.aborted) break;
      if (!f.endsWith(".md") || f === ENTRYPOINT_NAME) continue;
      const p = join(memoryDir, f);
      const [content, st] = await Promise.all([readFile(p, "utf8").catch(() => ""), stat(p).catch(() => null)]);
      if (!st) continue;
      const desc = content.split("\n").find((l) => l.startsWith("description:"))?.replace("description:", "").trim() ?? "";
      out.push({ filePath: p, filename: f, description: desc, mtimeMs: st.mtimeMs });
    }
    return out;
  } catch { return []; }
}
export function formatMemoryManifest(memories: MemoryHeader[]): string { return memories.map((m) => `- ${m.filename}: ${m.description}`).join("\n"); }
export const MEMORY_TYPES = ["user", "feedback", "project", "reference"] as const;
export const MEMORY_SYSTEM_PROMPT = "You are Skye memory selector. Given a query and memory file manifest, return JSON {selected_memories: string[]} with up to 5 filenames clearly useful. If unsure, return empty.";
