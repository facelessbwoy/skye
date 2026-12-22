import { useState } from "react";
import { MessageList } from "./components/MessageList.js";
import { Composer } from "./components/Composer.js";
import { PermissionDialog } from "./components/PermissionDialog.js";
import { createSession, streamMessage, resolvePermission, type PendingPermission } from "./api.js";
import type { SessionEvent } from "../../shared/types.js";

export function App() {
  const [events, setEvents] = useState<SessionEvent[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingPermission | null>(null);

  async function send(prompt: string) {
    let id = sessionId;
    if (!id) { id = await createSession(); setSessionId(id); }
    await streamMessage(id, prompt, (event) => {
      setEvents((e) => [...e, event]);
      if (event.type === "permission_request") setPending(event as unknown as PendingPermission);
    });
  }
  async function resolve(behavior: "allow" | "deny") {
    if (!pending || !sessionId) return;
    await resolvePermission(sessionId, pending.toolUseId, behavior);
    setPending(null);
  }
  return (
    <main>
      <h1>Skye</h1>
      <p className="tagline">by Cactus AI team</p>
      <MessageList events={events} />
      {pending && <PermissionDialog pending={pending} onResolve={resolve} />}
      <Composer onSend={send} />
    </main>
  );
}
