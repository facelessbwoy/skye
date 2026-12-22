// Skye shared DTOs — frontend imports this only, never core/.
export type SessionEvent = { type: string; [k: string]: unknown };
export type CreateSessionResponse = { id: string };
export type SendMessageRequest = { prompt: string };
export type PermissionRequest = { toolUseId: string; toolName: string; input: Record<string, unknown> };
