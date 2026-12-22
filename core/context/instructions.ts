// Skye instructions loader — AGENTS.md hierarchy (vendor-free).
import { readFile, readdir } from "node:fs/promises";
import { join, dirname } from "node:path";

export type MemoryFile = { path: string; content: string; source: "managed" | "user" | "project" | "local" };
const CANDIDATES = ["AGENTS.md", "CLAUDE.md", ".skye/AGENTS.md", ".claude/CLAUDE.md"];
export async function getMemoryFiles(cwd: string): Promise<MemoryFile[]> {
  const out: MemoryFile[] = [];
  const seen = new Set<string>();
  let dir = cwd;
  for (let i = 0; i < 20; i++) {
    for (const name of CANDIDATES) {
      const p = join(dir, name);
      if (seen.has(p)) continue;
      seen.add(p);
      try { const content = await readFile(p, "utf8"); out.push({ path: p, content, source: "project" }); } catch { /* absent */ }
    }
    try { const rules = join(dir, ".skye", "rules"); for (const f of await readdir(rules)) { if (f.endsWith(".md")) { const p = join(rules, f); try { out.push({ path: p, content: await readFile(p, "utf8"), source: "project" }); } catch {} } } } catch {}
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return out;
}
export function getClaudeMds(files: MemoryFile[]): string | null {
  if (files.length === 0) return null;
  return files.map((f) => `## ${f.path}\n${f.content}`).join("\n\n");
}
export async function getUserContext(cwd: string): Promise<{ instructions: string | null; currentDate: string }> {
  const files = await getMemoryFiles(cwd);
  return { instructions: getClaudeMds(files), currentDate: `Today's date is ${new Date().toISOString().slice(0, 10)}.` };
}
