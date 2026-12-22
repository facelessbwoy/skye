// First-Plan drop: slash-command registry (commands/) is out of scope.
// Lookups behave as "no such command" — identical to a build without the registry.
export type Command = any;
export type PromptCommand = any;
export type LocalJSXCommandContext = any;
export function builtInCommandNames(): Set<string> { return new Set<string>(); }
export function clearCommandsCache(): void {}
export function findCommand(..._a: any[]): any { return undefined; }
export function getCommand(..._a: any[]): any { return undefined; }
export function getCommandName(..._a: any[]): any { return undefined; }
export function getMcpSkillCommands(..._a: any[]): any[] { return []; }
export async function getSkillToolCommands(..._a: any[]): Promise<any[]> { return []; }
export function hasCommand(..._a: any[]): boolean { return false; }
export function isBridgeSafeCommand(..._a: any[]): boolean { return false; }

// Added for missing archive exports.
export type CommandBase = any;

export function getSlashCommandToolSkills(..._a: any[]): any[] { return []; }

// Auto-added for missing archive exports.
export type getCommands = any;
export const getCommands: any = (..._args: any[]) => null;
