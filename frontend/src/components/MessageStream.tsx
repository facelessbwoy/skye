import type { SessionEvent, MessageDTO, ContentBlock, ToolUseBlock, ToolResultBlock } from "../../../shared/types.js";
import { ToolCallCard } from "./ToolCallCard.js";

type RenderItem = { kind: "text"; text: string } | { kind: "message"; message: MessageDTO } | { kind: "system"; text: string };

function buildItems(events: SessionEvent[]): RenderItem[] {
  const items: RenderItem[] = [];
  let textBuf = "";
  const flush = () => { if (textBuf) { items.push({ kind: "text", text: textBuf }); textBuf = ""; } };
  for (const e of events) {
    if (e.type === "text") textBuf += e.text;
    else if (e.type === "assistant" || e.type === "user") { flush(); items.push({ kind: "message", message: e.message }); }
    else if (e.type === "error") { flush(); items.push({ kind: "system", text: `Error: ${e.error}` }); }
    else if (e.type === "terminal") { flush(); items.push({ kind: "system", text: `Turn ended: ${e.reason}` }); }
    else if (e.type === "compacted") { flush(); items.push({ kind: "system", text: `Context compacted — ${e.messageCount} messages kept` }); }
    else if (e.type === "hook_warning") { flush(); items.push({ kind: "system", text: `Hook warning (${e.hook ?? e.tool ?? "?"}): ${e.error}` }); }
    else if (e.type === "prompt_blocked") { flush(); items.push({ kind: "system", text: `Prompt blocked: ${e.error}` }); }
    // permission_request is handled by PermissionDialog in App.
  }
  flush();
  return items;
}

function collectToolResults(events: SessionEvent[]): Map<string, { content?: string; is_error?: boolean }> {
  const map = new Map<string, { content?: string; is_error?: boolean }>();
  for (const e of events) {
    if (e.type !== "assistant" && e.type !== "user") continue;
    for (const b of e.message.blocks) {
      if (b.type === "tool_result") {
        const r = b as ToolResultBlock;
        map.set(r.tool_use_id, { content: typeof r.content === "string" ? r.content : r.content !== undefined ? JSON.stringify(r.content) : undefined, is_error: r.is_error });
      }
    }
  }
  return map;
}

function MessageBlocks({ message, toolResults }: { message: MessageDTO; toolResults: Map<string, { content?: string; is_error?: boolean }> }) {
  return (
    <div className={`bubble ${message.type}`}>
      {message.blocks.map((b: ContentBlock, i: number) => {
        if (b.type === "text") return <p key={i}>{(b as { text: string }).text}</p>;
        if (b.type === "tool_use") {
          const t = b as ToolUseBlock;
          const r = toolResults.get(t.id);
          return <ToolCallCard key={i} name={t.name} input={t.input} result={r?.content} isError={r?.is_error} />;
        }
        return null;
      })}
    </div>
  );
}

export function MessageStream({ events }: { events: SessionEvent[] }) {
  const items = buildItems(events);
  const toolResults = collectToolResults(events);
  return (
    <div className="message-stream">
      {items.map((item, i) => {
        if (item.kind === "text") return <div key={i} className="bubble assistant"><p>{item.text}</p></div>;
        if (item.kind === "system") return <div key={i} className="system-line">{item.text}</div>;
        return <MessageBlocks key={i} message={item.message} toolResults={toolResults} />;
      })}
      {items.length === 0 && <p className="empty">Ask Skye anything to start.</p>}
    </div>
  );
}
