// Skye system prompt — branding: Skye by Cactus AI team. No vendor names in prompts.
export const SKYE_IDENTITY = "You are Skye, an AI agent built by the Cactus AI team.";
export function getSystemPrompt(tools: { name: string }[], model: string): string[] {
  return [
    SKYE_IDENTITY,
    "You are a helpful coding agent. Use the available tools to complete tasks fully and concisely.",
    `Model: ${model}`,
    `Tools: ${tools.map((t) => t.name).join(", ") || "none"}`,
    "Follow project instructions in AGENTS.md when present. Prefer small, verifiable steps.",
  ];
}
export function getUserContext(): { currentDate: string } { return { currentDate: `Today's date is ${new Date().toISOString().slice(0, 10)}.` }; }
export function getSystemContext(): Record<string, string> { return {}; }
export async function fetchSystemPromptParts(tools: { name: string }[], model: string) {
  const [defaultSystemPrompt, userContext, systemContext] = await Promise.all([Promise.resolve(getSystemPrompt(tools, model)), Promise.resolve(getUserContext()), Promise.resolve(getSystemContext())]);
  return { defaultSystemPrompt, userContext, systemContext };
}

export async function getFullSystemPrompt(tools: { name: string }[], model: string, cwd: string): Promise<string[]> {
  const { getUserContext } = await import("./instructions.js");
  const { getOutputStyleDirStyles, getOutputStyleSection } = await import("../outputStyles/loader.js");
  const { loadMemoryPrompt, getMemoryDir } = await import("../memory/memdir.js");
  const { getSkillDirCommands, formatSkillsWithinBudget } = await import("../skills/loader.js");
  const [base, userCtx, styles, memoryPrompt, skills] = await Promise.all([
    Promise.resolve(getSystemPrompt(tools, model)),
    getUserContext(cwd),
    getOutputStyleDirStyles(cwd),
    loadMemoryPrompt(getMemoryDir(cwd)),
    getSkillDirCommands(cwd),
  ]);
  const styleSection = getOutputStyleSection(styles[0] ?? null);
  const skillsSection = skills.length ? `## Skills\nInvoke a skill via the Skill tool when its description matches the task.\n${formatSkillsWithinBudget(skills)}` : null;
  return [
    ...base,
    ...(userCtx.instructions ? [`## Project instructions\n${userCtx.instructions}`] : []),
    ...(styleSection ? [styleSection] : []),
    ...(memoryPrompt ? [memoryPrompt] : []),
    ...(skillsSection ? [skillsSection] : []),
  ];
}
