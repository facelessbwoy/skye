// Skye memory extraction — forked-agent pattern at stop time (vendor-free).
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { Message } from "../schemas/message.js";
import { getAutoMemPath } from "./paths.js";

export const EXTRACT_PROMPT = "You are Skye memory extractor. Extract durable facts from the transcript and return JSON {memories: [{filename, content}]}. Write only lasting preferences, decisions, and project facts.";
export function createAutoMemCanUseTool(memoryDir: string) {
  return async (tool: { name: string }, input: Record<string, unknown>) => {
    const allowed = ["FileRead", "FileWrite", "FileEdit", "Glob", "Grep", "Bash"];
    if (!allowed.includes(tool.name)) return { behavior: "deny" as const, message: "Memory extraction: tool not allowed" };
    const p = String(input.file_path ?? input.path ?? "");
    if (p && !p.startsWith(memoryDir)) return { behavior: "deny" as const, message: "Memory extraction: outside memory dir" };
    return { behavior: "allow" as const };
  };
}
export async function executeExtractMemories(messages: Message[], projectRoot: string, memories: { filename: string; content: string }[]): Promise<string[]> {
  const dir = getAutoMemPath(projectRoot);
  await mkdir(dir, { recursive: true });
  const written: string[] = [];
  for (const m of memories) { const p = join(dir, m.filename); await writeFile(p, m.content, "utf8"); written.push(p); }
  void messages;
  return written;
}
