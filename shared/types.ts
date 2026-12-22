// Skye shared contract — v1. Frontend imports these; harness emits these on the wire.
// `core/api/types.ts` maps internal engine events → these DTOs. Bump SHARED_CONTRACT_VERSION on breaking changes.
export const SHARED_CONTRACT_VERSION = 1;

export type TextBlock = { type: "text"; text: string };
export type ToolUseBlock = { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };
export type ToolResultBlock = { type: "tool_result"; tool_use_id: string; content?: string; is_error?: boolean };
export type ContentBlock = TextBlock | ToolUseBlock | ToolResultBlock | { type: string; [k: string]: unknown };
export type MessageDTO = { type: "user" | "assistant" | "system" | "attachment"; uuid: string; timestamp: string; blocks: ContentBlock[] };

export type PermissionRequest = { toolUseId: string; toolName: string; input: Record<string, unknown> };
export type PermissionRuleDTO = { toolName: string; pattern?: string };

// HTTP DTOs
export type HealthResponse = { ok: boolean; agent: string; team: string };
export type CreateSessionResponse = { id: string };
export type SendMessageRequest = { prompt: string };
export type SessionListResponse = { sessions: string[] };
export type TranscriptResponse = { messages: MessageDTO[] };
export type ProviderSettingsDTO = { baseUrl?: string; apiKeyEnv?: string };
export type SettingsDTO = {
  model?: string;
  provider?: string;
  providers?: Record<string, ProviderSettingsDTO>;
  permissionMode?: "default" | "acceptEdits" | "bypassPermissions" | "plan" | "auto" | "dontAsk";
  tokenBudget?: number;
  allowRules?: PermissionRuleDTO[];
  denyRules?: PermissionRuleDTO[];
  askRules?: PermissionRuleDTO[];
};
export type SettingsResponse = { settings: SettingsDTO };
export type ProviderInfo = { id: string; displayName: string; active: boolean; configured: boolean };
export type ProvidersResponse = { providers: ProviderInfo[] };
export type ModelInfo = { id: string; ownedBy?: string; description?: string };
export type ModelsResponse = { models: ModelInfo[] };
export type SkillDTO = { name: string; description: string };
export type AgentDefinitionDTO = { name: string; description: string; source: "builtin" | "custom" | "plugin" };

// SSE stream events (discriminated union on `type`)
export type StreamTextEvent = { type: "text"; text: string };
export type AssistantStreamEvent = { type: "assistant"; message: MessageDTO };
export type UserStreamEvent = { type: "user"; message: MessageDTO };
export type PermissionRequestEvent = { type: "permission_request" } & PermissionRequest;
export type ErrorStreamEvent = { type: "error"; error: string };
export type CompactedStreamEvent = { type: "compacted"; messageCount: number };
export type HookWarningEvent = { type: "hook_warning"; hook?: string; tool?: string; error: string };
export type PromptBlockedEvent = { type: "prompt_blocked"; error: string };
export type TerminalStreamEvent = { type: "terminal"; reason: "completed" | "max_turns" | "token_budget" | "aborted" | "api_error" | string };
export type SessionEvent =
  | StreamTextEvent
  | AssistantStreamEvent
  | UserStreamEvent
  | PermissionRequestEvent
  | ErrorStreamEvent
  | CompactedStreamEvent
  | HookWarningEvent
  | PromptBlockedEvent
  | TerminalStreamEvent;
