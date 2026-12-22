// Skye internal → shared contract mapper. Server emits ONLY shared/ DTOs on the wire.
import type { Message } from "../schemas/message.js";
import type { SessionEvent, MessageDTO, ContentBlock } from "../../shared/types.js";

function toMessageDTO(m: Message): MessageDTO {
  const base = { uuid: m.uuid, timestamp: m.timestamp };
  if (m.type === "user" || m.type === "assistant") {
    const content = (m as { message: { content: unknown } }).message.content;
    const blocks: ContentBlock[] = typeof content === "string" ? [{ type: "text", text: content }] : (content as ContentBlock[]);
    return { type: m.type, ...base, blocks };
  }
  if (m.type === "system") return { type: "system", ...base, blocks: [{ type: "text", text: (m as { content?: string }).content ?? "" }] };
  if (m.type === "attachment") {
    const att = (m as { attachment?: { content?: string } }).attachment;
    return { type: "attachment", ...base, blocks: [{ type: "text", text: att?.content ?? "" }] };
  }
  return { type: "user", ...base, blocks: [] };
}

export function toSharedEvent(event: unknown): SessionEvent {
  const e = event as Record<string, unknown>;
  switch (e.type) {
    case "text_delta": return { type: "text", text: String(e.text ?? "") };
    case "user":
    case "assistant": return { type: e.type, message: toMessageDTO(event as Message) };
    case "permission_request": return event as SessionEvent;
    case "error": return { type: "error", error: String(e.error ?? "") };
    case "compacted": return { type: "compacted", messageCount: Number(e.messageCount ?? 0) };
    case "hook_warning": return { type: "hook_warning", hook: e.hook as string | undefined, tool: e.tool as string | undefined, error: String(e.error ?? "") };
    case "prompt_blocked": return { type: "prompt_blocked", error: String(e.error ?? "") };
    default:
      if (typeof e.reason === "string") return { type: "terminal", reason: e.reason };
      return { type: "error", error: `unknown event: ${JSON.stringify(e).slice(0, 200)}` };
  }
}
