// Skye hook schemas (from schemas/hooks.ts).
import { z } from "zod";
export const HookEventSchema = z.enum(["PreToolUse", "PostToolUse", "PostToolUseFailure", "PermissionRequest", "PermissionDenied", "UserPromptSubmit", "SessionStart", "SessionEnd", "Stop", "SubagentStart", "PreCompact", "PostCompact", "Notification", "ConfigChange", "CwdChanged", "FileChanged", "InstructionsLoaded", "Setup"]);
export type HookEvent = z.infer<typeof HookEventSchema>;
export const HookCommandSchema = z.union([
  z.object({ type: z.literal("command"), command: z.string(), timeout: z.number().optional() }),
  z.object({ type: z.literal("prompt"), prompt: z.string() }),
  z.object({ type: z.literal("agent"), prompt: z.string() }),
  z.object({ type: z.literal("http"), url: z.string(), method: z.string().optional() }),
]);
export type HookCommand = z.infer<typeof HookCommandSchema>;
export const HookMatcherSchema = z.object({ matcher: z.string().optional(), hooks: z.array(HookCommandSchema) });
export type HookMatcher = z.infer<typeof HookMatcherSchema>;
export const HooksSchema = z.record(HookEventSchema, z.array(HookMatcherSchema));
export type HooksSettings = z.infer<typeof HooksSchema>;
