// Skye output styles — .skye/output-styles/*.md (from outputStyles/*).
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseFrontmatter } from "../skills/loader.js";

export type OutputStyleConfig = { name: string; description: string; prompt: string; keepCodingInstructions?: boolean };
export async function getOutputStyleDirStyles(cwd: string): Promise<OutputStyleConfig[]> {
  const out: OutputStyleConfig[] = [];
  try {
    for (const f of await readdir(join(cwd, ".skye", "output-styles"))) {
      if (!f.endsWith(".md")) continue;
      try { const raw = await readFile(join(cwd, ".skye", "output-styles", f), "utf8"); const { frontmatter, content } = parseFrontmatter(raw); out.push({ name: frontmatter.name ?? f.replace(/\.md$/, ""), description: frontmatter.description ?? "", prompt: content.trim(), keepCodingInstructions: frontmatter["keep-coding-instructions"] === "true" }); } catch {}
    }
  } catch {}
  return out;
}
export function getOutputStyleSection(style: OutputStyleConfig | null): string | null { return style ? `Output style (${style.name}): ${style.prompt}` : null; }
