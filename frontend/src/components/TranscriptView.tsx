import { useEffect, useState } from "react";
import type { MessageDTO, SessionEvent } from "../../../shared/types.js";
import type { SkyeClient } from "../../../shared/client.js";
import { MessageStream } from "./MessageStream.js";

function toEvents(messages: MessageDTO[]): SessionEvent[] {
  return messages.map((m) => (m.type === "assistant" ? { type: "assistant", message: m } : { type: "user", message: m }));
}

export function TranscriptView({ client, sessionId }: { client: SkyeClient; sessionId: string | null }) {
  const [messages, setMessages] = useState<MessageDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!sessionId) { setMessages(null); return; }
    let cancelled = false;
    client.fetchTranscript(sessionId).then((m) => { if (!cancelled) { setMessages(m); setError(null); } }).catch((e: unknown) => { if (!cancelled) setError(String(e)); });
    return () => { cancelled = true; };
  }, [client, sessionId]);
  if (!sessionId) return <div className="panel"><p className="empty">Select a session to view its transcript.</p></div>;
  if (error) return <div className="panel"><p className="system-line">{error}</p></div>;
  if (messages === null) return <div className="panel"><p className="empty">Loading…</p></div>;
  return <div className="panel"><h2>Transcript</h2><MessageStream events={toEvents(messages)} /></div>;
}
