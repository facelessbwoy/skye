// Skye bundled skills — Anthropic skills kept (no-auth), vendor-free descriptions.
import type { Skill } from "./loader.js";

export type BundledSkillDefinition = { name: string; description: string; getPromptForCommand: (args: string) => string };
const registry = new Map<string, BundledSkillDefinition>();
export function registerBundledSkill(def: BundledSkillDefinition): void { registry.set(def.name, def); }
export function getBundledSkills(): Skill[] { return [...registry.values()].map((d) => ({ name: d.name, description: d.description, content: d.getPromptForCommand(""), source: "bundled" })); }
export function clearBundledSkills(): void { registry.clear(); }
registerBundledSkill({ name: "remember", description: "Save a durable memory for future sessions", getPromptForCommand: () => "Use memory tools to save the requested fact to long-term memory." });
registerBundledSkill({ name: "simplify", description: "Simplify code while preserving behavior", getPromptForCommand: () => "Refactor the target code for clarity without changing behavior." });
registerBundledSkill({ name: "verify", description: "Verify changes with tests and typecheck", getPromptForCommand: () => "Run typecheck and relevant tests; report results." });
