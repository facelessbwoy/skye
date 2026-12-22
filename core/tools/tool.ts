// Skye Tool interface — de-Reactified from source Tool.ts. No UI render methods.
import type { z } from "zod";
import type { AssistantMessage, Message } from "../schemas/message.js";
import type { ToolUseContext } from "../agent/context.js";

export type AnyObject = z.ZodType<{ [k: string]: unknown }>;
export type ToolResult<T = unknown> = { content: T; isError?: boolean; contextModifier?: (ctx: ToolUseContext) => ToolUseContext };
export type ValidationResult = { result: true } | { result: false; message: string; errorCode: number };
export type PermissionResult = { behavior: "allow" | "deny" | "ask"; message?: string; updatedInput?: Record<string, unknown> };
export type ToolCallProgress<P = unknown> = (data: P) => void;

export type Tool<Input extends AnyObject = AnyObject, Output = unknown, P = unknown> = {
  name: string;
  aliases?: string[];
  searchHint?: string;
  isMcp?: boolean;
  inputSchema: Input;
  inputJsonSchema?: unknown;
  outputSchema?: z.ZodType<unknown>;
  maxResultSizeChars: number;
  call(args: z.infer<Input>, context: ToolUseContext, canUseTool: CanUseToolFn, parentMessage: AssistantMessage, onProgress?: ToolCallProgress<P>): Promise<ToolResult<Output>>;
  description(input: z.infer<Input>, opts: { isNonInteractiveSession: boolean }): Promise<string>;
  prompt(opts: { tools: Tools }): Promise<string>;
  validateInput?(input: z.infer<Input>, context: ToolUseContext): Promise<ValidationResult>;
  checkPermissions(input: z.infer<Input>, context: ToolUseContext): Promise<PermissionResult>;
  isConcurrencySafe(input: z.infer<Input>): boolean;
  isReadOnly(input: z.infer<Input>): boolean;
  isDestructive?(input: z.infer<Input>): boolean;
  isEnabled(): boolean;
  userFacingName(input: Partial<z.infer<Input>> | undefined): string;
  getToolUseSummary?(input: Partial<z.infer<Input>> | undefined): string | null;
  getActivityDescription?(input: Partial<z.infer<Input>> | undefined): string | null;
  toAutoClassifierInput(input: z.infer<Input>): unknown;
  mapToolResultToToolResultBlockParam(content: Output, toolUseID: string): { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };
  backfillObservableInput?(input: Record<string, unknown>): void;
  interruptBehavior?(): "cancel" | "block";
  requiresUserInteraction?(): boolean;
};
export type Tools = readonly Tool[];
export type CanUseToolFn = (tool: Tool, input: Record<string, unknown>, context: ToolUseContext, assistantMessage: AssistantMessage, toolUseID: string) => Promise<PermissionResult>;
export function toolMatchesName(tool: Tool, name: string): boolean { return tool.name === name || (tool.aliases ?? []).includes(name); }
export function findToolByName(tools: Tools, name: string): Tool | undefined { return tools.find((t) => toolMatchesName(t, name)); }
export function buildTool<D extends Tool>(def: D): D { return def; }
