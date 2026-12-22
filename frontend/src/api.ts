// Skye frontend API layer — talks to harness via HTTP+SSE using shared/ DTOs only.
import type { SessionEvent, CreateSessionResponse } from "../../shared/types.js";

export type PendingPermission = { type: "permission_request"; toolUseId: string; toolName: string; input: Record<string, unknown> };

export async function createSession(): Promise<string> {
  const r = await fetch("/sessions", { method: "POST" });
  if (!r.ok) throw new Error(`createSession failed: ${r.status}`);
  return (await r.json() as CreateSessionResponse).id;
}
export async function streamMessage(sessionId: string, prompt: string, onEvent: (event: SessionEvent) => void): Promise<void> {
  const res = await fetch(`/sessions/${sessionId}/messages`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt }) });
  if (!res.ok || !res.body) throw new Error(`streamMessage failed: ${res.status}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const parts = buf.split("\n\n");
    buf = parts.pop() ?? "";
    for (const part of parts) {
      for (const line of part.split("\n")) {
        if (!line.startsWith("data:")) continue;
        try { onEvent(JSON.parse(line.slice(5).trim()) as SessionEvent); } catch { /* partial frame */ }
      }
    }
  }
}
export async function resolvePermission(sessionId: string, toolUseId: string, behavior: "allow" | "deny"): Promise<void> {
  const r = await fetch(`/sessions/${sessionId}/permissions/${toolUseId}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ behavior }) });
  if (!r.ok) throw new Error(`resolvePermission failed: ${r.status}`);
}
export async function fetchTranscript(sessionId: string): Promise<SessionEvent[]> {
  const r = await fetch(`/sessions/${sessionId}/transcript`);
  if (!r.ok) throw new Error(`fetchTranscript failed: ${r.status}`);
  return ((await r.json()) as { messages: SessionEvent[] }).messages;
}
