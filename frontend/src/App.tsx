import { useState } from "react";
import { MessageList } from "./components/MessageList.js";
import { Composer } from "./components/Composer.js";
import type { SessionEvent } from "../../shared/types.js";

export function App() {
  const [events, setEvents] = useState<SessionEvent[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  async function send(prompt: string) {
    let id = sessionId;
    if (!id) { const r = await fetch("/sessions", { method: "POST" }); const j = (await r.json()) as { id: string }; id = j.id; setSessionId(id); }
    const res = await fetch(`/sessions/${id}/messages`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt }) });
    const reader = res.body?.getReader();
    if (!reader) return;
    const dec = new TextDecoder();
    let buf = "";
    for (;;) { const { done, value } = await reader.read(); if (done) break; buf += dec.decode(value); const parts = buf.split("\n\n"); buf = parts.pop() ?? ""; for (const p of parts) { const line = p.replace(/^data: /, ""); if (line) setEvents((e) => [...e, JSON.parse(line) as SessionEvent]); } }
  }
  return (<main><h1>Skye</h1><p>by Cactus AI team</p><MessageList events={events} /><Composer onSend={send} /></main>);
}
