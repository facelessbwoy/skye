// Skye ToolUseContext — core fields only (UI callbacks removed).
import type { Message } from "../schemas/message.js";
import type { Tools } from "../tools/tool.js";

export type PermissionRule = { toolName: string; pattern?: string };
export type ToolPermissionContext = {
  mode: "default" | "acceptEdits" | "bypassPermissions" | "plan" | "auto" | "dontAsk";
  additionalWorkingDirectories: Map<string, unknown>;
  alwaysAllowRules: PermissionRule[];
  alwaysDenyRules: PermissionRule[];
  alwaysAskRules: PermissionRule[];
  isBypassPermissionsModeAvailable: boolean;
};
export type ToolUseContext = {
  options: { commands: unknown[]; mainLoopModel: string; tools: Tools; thinkingConfig: { type: string }; mcpClients: unknown[]; isNonInteractiveSession: boolean; agentDefinitions: { activeAgents: unknown[]; allAgents: unknown[] }; customSystemPrompt?: string; appendSystemPrompt?: string };
  abortController: AbortController;
  readFileState: Map<string, unknown>;
  getAppState(): { toolPermissionContext: ToolPermissionContext };
  setAppState(f: (prev: { toolPermissionContext: ToolPermissionContext }) => { toolPermissionContext: ToolPermissionContext }): void;
  messages: Message[];
  setInProgressToolUseIDs: (f: (prev: Set<string>) => Set<string>) => void;
  setResponseLength: (f: (prev: number) => number) => void;
  updateFileHistoryState: (f: (prev: unknown) => unknown) => void;
  updateAttributionState: (f: (prev: unknown) => unknown) => void;
  agentId?: string;
  agentType?: string;
  queryTracking?: { chainId: string; depth: number };
  contentReplacementState?: unknown;
  localDenialTracking?: unknown;
};
