// Skye skills loader — .skye/skills/*/SKILL.md + bundled (vendor-free).
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export type Skill = { name: string; description: string; content: string; source: string };
export function parseFrontmatter(raw: string): { frontmatter: Record<string, string>; content: string } {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) return { frontmatter: {}, content: raw };
  const frontmatter: Record<string, string> = {};
  for (const line of m[1]!.split("\n")) { const i = line.indexOf(":"); if (i > 0) frontmatter[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  return { frontmatter, content: m[2]! };
}
export async function loadSkillsFromDir(dir: string): Promise<Skill[]> {
  const out: Skill[] = [];
  try {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const p = join(dir, entry.name, "SKILL.md");
      try { const raw = await readFile(p, "utf8"); const { frontmatter, content } = parseFrontmatter(raw); out.push({ name: frontmatter.name ?? entry.name, description: frontmatter.description ?? "", content, source: p }); } catch {}
    }
  } catch {}
  return out;
}
export async function getSkillDirCommands(cwd: string): Promise<Skill[]> {
  return loadSkillsFromDir(join(cwd, ".skye", "skills"));
}
export function formatSkillsWithinBudget(skills: Skill[], budgetChars = 8000): string {
  let used = 0; const lines: string[] = [];
  for (const s of skills) { const line = `- ${s.name}: ${s.description}`; if (used + line.length > budgetChars) break; lines.push(line); used += line.length; }
  return lines.join("\n");
}
