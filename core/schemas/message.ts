// Skye message schemas — authors types/message.ts (missing from source archive).
// Branding: Skye by Cactus AI team. No vendor references in prompts.
import { z } from "zod";

export const TextBlockSchema = z.object({ type: z.literal("text"), text: z.string() });
export const ToolUseBlockSchema = z.object({ type: z.literal("tool_use"), id: z.string(), name: z.string(), input: z.record(z.unknown()) });
export const ToolResultBlockSchema = z.object({ type: z.literal("tool_result"), tool_use_id: z.string(), content: z.union([z.string(), z.array(z.unknown())]).optional(), is_error: z.boolean().optional() });
export const ContentBlockSchema = z.union([TextBlockSchema, ToolUseBlockSchema, ToolResultBlockSchema, z.object({ type: z.string() }).passthrough()]);

export const UserMessageSchema = z.object({ type: z.literal("user"), uuid: z.string(), timestamp: z.string(), message: z.object({ role: z.literal("user"), content: z.union([z.string(), z.array(ContentBlockSchema)]) }), isMeta: z.boolean().optional(), toolUseResult: z.string().optional(), sourceToolAssistantUUID: z.string().optional() });
export const AssistantMessageSchema = z.object({ type: z.literal("assistant"), uuid: z.string(), timestamp: z.string(), message: z.object({ id: z.string(), role: z.literal("assistant"), content: z.array(ContentBlockSchema), model: z.string().optional(), stop_reason: z.string().nullable().optional(), usage: z.record(z.number()).optional() }), requestId: z.string().optional(), apiError: z.string().optional(), isApiErrorMessage: z.boolean().optional() });
export const SystemMessageSchema = z.object({ type: z.literal("system"), uuid: z.string(), timestamp: z.string(), subtype: z.string().optional(), content: z.string().optional() });
export const AttachmentMessageSchema = z.object({ type: z.literal("attachment"), uuid: z.string(), timestamp: z.string(), attachment: z.record(z.unknown()) });
export const ProgressMessageSchema = z.object({ type: z.literal("progress"), uuid: z.string(), timestamp: z.string(), data: z.record(z.unknown()) });
export const MessageSchema = z.union([UserMessageSchema, AssistantMessageSchema, SystemMessageSchema, AttachmentMessageSchema, ProgressMessageSchema]);
export type ContentBlock = z.infer<typeof ContentBlockSchema>;
export type Message = z.infer<typeof MessageSchema>;
export type UserMessage = z.infer<typeof UserMessageSchema>;
export type AssistantMessage = z.infer<typeof AssistantMessageSchema>;
export type SystemMessage = z.infer<typeof SystemMessageSchema>;
export type AttachmentMessage = z.infer<typeof AttachmentMessageSchema>;
export type ProgressMessage = z.infer<typeof ProgressMessageSchema>;
export type StreamEvent = { type: string; [k: string]: unknown };
export type TombstoneMessage = { type: "tombstone"; message: AssistantMessage };
export type ToolUseSummaryMessage = { type: "tool_use_summary"; summary: string };
export type RequestStartEvent = { type: "stream_request_start" };
