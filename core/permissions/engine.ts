// Skye permission engine — rules + modes (from utils/permissions/*).
import type { Tool, PermissionResult, CanUseToolFn } from "../tools/tool.js";
import type { ToolUseContext } from "../agent/context.js";
import type { AssistantMessage } from "../schemas/message.js";

export type PermissionMode = "default" | "acceptEdits" | "bypassPermissions" | "plan" | "auto" | "dontAsk";
export type Rule = { toolName: string; pattern?: string; behavior: "allow" | "deny" | "ask"; source: string };
export function matchRule(rule: Rule, toolName: string, input: Record<string, unknown>): boolean {
  if (rule.toolName !== "*" && rule.toolName !== toolName) return false;
  if (!rule.pattern) return true;
  const target = String(input.command ?? input.file_path ?? input.path ?? "");
  return target.startsWith(rule.pattern.replace(/\*$/, ""));
}
export function checkRuleBasedPermissions(toolName: string, input: Record<string, unknown>, rules: Rule[]): PermissionResult | null {
  for (const r of rules) if (matchRule(r, toolName, input)) return { behavior: r.behavior, message: `Rule ${r.source}` };
  return null;
}
export const hasPermissionsToUseTool: CanUseToolFn = async (tool: Tool, input: Record<string, unknown>, context: ToolUseContext, _assistant: AssistantMessage, _id: string): Promise<PermissionResult> => {
  const mode = context.getAppState().toolPermissionContext.mode as PermissionMode;
  if (mode === "bypassPermissions") return { behavior: "allow" };
  if (mode === "dontAsk") return { behavior: "deny", message: "dontAsk mode" };
  const toolResult = await tool.checkPermissions(input as never, context);
  if (toolResult.behavior !== "ask") return toolResult;
  if (mode === "acceptEdits" && tool.isReadOnly(input as never)) return { behavior: "allow" };
  if (mode === "plan" && !tool.isReadOnly(input as never)) return { behavior: "deny", message: "Plan mode: read-only" };
  return toolResult;
};
