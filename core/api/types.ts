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

function sdkMessageToDTO(msg: Record<string, unknown>, uuid: string, timestamp: unknown): MessageDTO {
  const raw = msg.content;
  const blocks: ContentBlock[] = typeof raw === "string"
    ? [{ type: "text", text: raw }]
    : Array.isArray(raw) ? (raw as ContentBlock[]) : [];
  return { type: (msg.role === "user" ? "user" : "assistant") as "user" | "assistant", uuid, timestamp: String(timestamp ?? new Date().toISOString()), blocks };
}

// Engine events (verbatim query.ts / SDK shapes) → shared SessionEvents.
// Returns a list: `result` maps to final text + terminal. Null/empty = nothing on the wire.
export function toSharedEvent(event: unknown): SessionEvent[] {
  const e = event as Record<string, any>;
  switch (e.type) {
    case "text_delta": return [{ type: "text", text: String(e.text ?? "") }];
    case "stream_event": {
      const ev = e.event;
      if (ev?.type === "content_block_delta" && ev.delta?.type === "text_delta") {
        return [{ type: "text", text: String(ev.delta.text ?? "") }];
      }
      return [];
    }
    case "user":
    case "assistant": {
      const msg = e.message ?? {};
      const uuid = String(e.uuid ?? crypto.randomUUID());
      return [{ type: e.type, message: sdkMessageToDTO(msg, uuid, e.timestamp) }];
    }
    case "system": {
      if (e.subtype === "compact_boundary") return [{ type: "compacted", messageCount: Number(e.message_count ?? 0) }];
      return []; // init / progress / retry notices: not part of the shared v1 contract
    }
    case "tool_use_summary": return [];
    case "result": {
      const out: SessionEvent[] = [];
      const text = typeof e.result === "string" ? e.result : "";
      if (e.is_error) out.push({ type: "error", error: text || String(e.subtype ?? "model error") });
      else if (text) out.push({ type: "text", text });
      out.push({ type: "terminal", reason: e.is_error ? "api_error" : "completed" });
      return out;
    }
    case "permission_request": return [event as SessionEvent];
    case "error": return [{ type: "error", error: String(e.error ?? "") }];
    case "compacted": return [{ type: "compacted", messageCount: Number(e.messageCount ?? 0) }];
    case "hook_warning": return [{ type: "hook_warning", hook: e.hook as string | undefined, tool: e.tool as string | undefined, error: String(e.error ?? "") }];
    case "prompt_blocked": return [{ type: "prompt_blocked", error: String(e.error ?? "") }];
    default:
      if (typeof e.reason === "string") return [{ type: "terminal", reason: e.reason }];
      return []; // unknown engine event: drop (v1 contract has no catch-all)
  }
}
