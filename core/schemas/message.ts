// Permissive message model. The archive's src/types/message.ts was absent (D1);
// shapes here are reconstructed from usage across the ported codebase and stay
// open ([key: string]: any) so every field the original code touches resolves.

export type UUID = string;

export type ContentBlock = any;

export interface UserMessage {
  type: 'user';
  uuid: string;
  timestamp: string;
  message: { role: 'user'; content: any; [key: string]: any };
  [key: string]: any;
}

export interface AssistantMessage {
  type: 'assistant';
  uuid: string;
  timestamp: string;
  message: {
    id?: string;
    role: 'assistant';
    content: ContentBlock[];
    model?: string;
    stop_reason?: string | null;
    usage?: any;
    [key: string]: any;
  };
  [key: string]: any;
}

export interface SystemMessage {
  type: 'system';
  uuid: string;
  timestamp: string;
  subtype?: string;
  content?: string;
  [key: string]: any;
}

export interface AttachmentMessage<A = any> {
  type: 'attachment';
  uuid: string;
  timestamp: string;
  attachment: A;
  [key: string]: any;
}

export interface ProgressMessage<T = any> {
  type: 'progress';
  uuid: string;
  timestamp: string;
  data: T;
  [key: string]: any;
}

export type Message = any;

export type StreamEvent = any;
export type RequestStartEvent = any;
export type ToolUseSummaryMessage = any;
export type TombstoneMessage = any;
export type NormalizedUserMessage = any;
export type NormalizedAssistantMessage<T = any> = any;
export type NormalizedMessage = any;
export type RenderableMessage = any;
export type CollapsibleMessage = any;
export type CollapsedReadSearchGroup = any;
export type HookResultMessage = any;
export type MessageOrigin = any;
export type PartialCompactDirection = any;
export type SystemMessageLevel = any;
export type SystemAPIErrorMessage = any;
export type SystemApiMetricsMessage = any;
export type SystemAgentsKilledMessage = any;
export type SystemAwaySummaryMessage = any;
export type SystemBridgeStatusMessage = any;
export type SystemCompactBoundaryMessage = any;
export type SystemFileSnapshotMessage = any;
export type SystemInformationalMessage = any;
export type SystemLocalCommandMessage = any;
export type SystemMemorySavedMessage = any;
export type SystemMicrocompactBoundaryMessage = any;
export type SystemPermissionRetryMessage = any;
export type SystemScheduledTaskFireMessage = any;
export type SystemStopHookSummaryMessage = any;
export type SystemTurnDurationMessage = any;
export type SdkWorkflowProgress = any;

// Stop-hook summary payload (used by query/stopHooks.ts and utils/messages.ts).
export interface StopHookInfo {
  command: string;
  promptText?: string;
  durationMs?: number;
}

// Loose zod stand-ins (no runtime consumers beyond this module).
import { z } from 'zod';
export const ContentBlockSchema = z.any();
export const UserMessageSchema = z.any();
export const AssistantMessageSchema = z.any();
export const SystemMessageSchema = z.any();
export const AttachmentMessageSchema = z.any();
export const ProgressMessageSchema = z.any();
export const MessageSchema = z.any();
export type ContentBlockParamLoose = any;

export type SerializedMessage = { type: 'user' | 'assistant' | 'system' | 'result' | 'tool_use' | 'tool_result'; [k: string]: any };
