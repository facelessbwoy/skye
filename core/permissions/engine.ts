// Skye permission engine — rules + modes (from utils/permissions/*).
import type { Tool, PermissionResult, CanUseToolFn } from "../tools/tool.js";
import type { ToolUseContext, PermissionRule } from "../agent/context.js";
import type { AssistantMessage } from "../schemas/message.js";

export type PermissionMode = "default" | "acceptEdits" | "bypassPermissions" | "plan" | "auto" | "dontAsk";
export type Rule = PermissionRule & { behavior: "allow" | "deny" | "ask"; source: string };

export function matchRule(rule: Rule, toolName: string, input: Record<string, unknown>): boolean {
  if (rule.toolName !== "*" && rule.toolName !== toolName) return false;
  if (!rule.pattern) return true;
  const target = String(input.command ?? input.file_path ?? input.path ?? "");
  return target.startsWith(rule.pattern.replace(/\*$/, ""));
}
export function checkRuleBasedPermissions(toolName: string, input: Record<string, unknown>, rules: Rule[]): PermissionResult | null {
  for (const r of rules) if (matchRule(r, toolName, input)) return { behavior: r.behavior, message: `Rule (${r.source})` };
  return null;
}
function withBehavior(rules: PermissionRule[], behavior: Rule["behavior"], source: string): Rule[] {
  return rules.map((r) => ({ ...r, behavior, source }));
}

export const hasPermissionsToUseTool: CanUseToolFn = async (
  tool: Tool,
  input: Record<string, unknown>,
  context: ToolUseContext,
  _assistant: AssistantMessage,
  _id: string,
): Promise<PermissionResult> => {
  const pc = context.getAppState().toolPermissionContext;
  const mode = pc.mode as PermissionMode;
  const toolName = tool.name;

  // 1. Deny rules always win.
  const denied = checkRuleBasedPermissions(toolName, input, withBehavior(pc.alwaysDenyRules, "deny", "settings.denyRules"));
  if (denied) return denied;
  if (mode === "dontAsk") return { behavior: "deny", message: "dontAsk permission mode: approval unavailable, denied by policy" };
  // 2. Plan mode is read-only regardless of rules below allow.
  if (mode === "plan" && !tool.isReadOnly(input as never)) return { behavior: "deny", message: "Plan mode: read-only tools only" };
  // 3. Pre-authorized allow rules.
  const allowed = checkRuleBasedPermissions(toolName, input, withBehavior(pc.alwaysAllowRules, "allow", "settings.allowRules"));
  if (allowed) return allowed;
  // 4. bypassPermissions (must be explicitly enabled at session start).
  if (mode === "bypassPermissions") return { behavior: "allow" };
  // 5. Tool's own permission check (ask → interactive approval below).
  const toolResult = await tool.checkPermissions(input as never, context);
  if (toolResult.behavior !== "ask") return toolResult;
  // 6. acceptEdits auto-approves file edits only.
  if (mode === "acceptEdits" && (toolName === "FileWrite" || toolName === "FileEdit")) return { behavior: "allow" };
  // 7. Explicit ask rules force the prompt even for otherwise-allowed tools.
  const asked = checkRuleBasedPermissions(toolName, input, withBehavior(pc.alwaysAskRules, "ask", "settings.askRules"));
  if (asked) return asked;
  return toolResult;
};
