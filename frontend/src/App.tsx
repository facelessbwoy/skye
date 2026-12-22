import { useCallback, useEffect, useMemo, useState } from "react";
import { SkyeClient } from "../../shared/client.js";
import type { PermissionRequestEvent, SessionEvent, SettingsDTO } from "../../shared/types.js";
import { Header } from "./components/Header.js";
import { SessionList } from "./components/SessionList.js";
import { MessageStream } from "./components/MessageStream.js";
import { Composer } from "./components/Composer.js";
import { Greeting } from "./components/Greeting.js";
import { PermissionDialog } from "./components/PermissionDialog.js";
import { TranscriptView } from "./components/TranscriptView.js";
import { SettingsPanel } from "./components/SettingsPanel.js";

export function App() {
  const client = useMemo(() => new SkyeClient(import.meta.env.VITE_SKYE_HARNESS_URL ?? ""), []);
  const [sessions, setSessions] = useState<string[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [events, setEvents] = useState<SessionEvent[]>([]);
  const [pending, setPending] = useState<PermissionRequestEvent | null>(null);
  const [panel, setPanel] = useState<"transcript" | "settings" | null>(null);
  const [settings, setSettings] = useState<SettingsDTO | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState("");

  const refreshSessions = useCallback(() => {
    client.listSessions().then(setSessions).catch((e: unknown) => setError(String(e)));
  }, [client]);
  useEffect(() => {
    refreshSessions();
    client.getSettings().then(setSettings).catch((e: unknown) => setError(String(e)));
  }, [client, refreshSessions]);

  async function send() {
    const prompt = draft.trim();
    if (!prompt || streaming) return;
    setError(null);
    setDraft("");
    let id = currentId;
    try {
      if (!id) {
        id = await client.createSession();
        setCurrentId(id);
        setEvents([]);
        await refreshSessions();
      }
      setStreaming(true);
      await client.streamMessage(id, prompt, (event) => {
        setEvents((e) => [...e, event]);
        if (event.type === "permission_request") setPending(event);
      });
    } catch (e) {
      setError(String(e));
    } finally {
      setStreaming(false);
    }
  }
  async function resolve(behavior: "allow" | "deny") {
    if (!pending || !currentId) return;
    try {
      await client.resolvePermission(currentId, pending.toolUseId, behavior);
      setPending(null);
    } catch (e) {
      setError(String(e));
    }
  }
  async function selectSession(id: string) {
    setCurrentId(id);
    setPending(null);
    setEvents([]);
    setError(null);
    try {
      const messages = await client.fetchTranscript(id);
      setEvents(messages.map((m) => (m.type === "assistant" ? { type: "assistant", message: m } : { type: "user", message: m })));
    } catch (e) {
      setError(String(e));
    }
  }
  async function newSession() {
    setCurrentId(null);
    setEvents([]);
    setPending(null);
    setDraft("");
  }
  async function deleteSession(id: string) {
    try {
      await client.deleteSession(id);
      if (id === currentId) await newSession();
      await refreshSessions();
    } catch (e) {
      setError(String(e));
    }
  }
  async function saveSettings(patch: Partial<SettingsDTO>) {
    const next = await client.updateSettings(patch);
    setSettings(next);
  }

  return (
    <div className="app">
      <Header panel={panel} onTogglePanel={setPanel} onToggleSessions={() => setDrawerOpen((v) => !v)} />
      <div className="layout">
        <SessionList
          sessions={sessions}
          currentId={currentId}
          open={drawerOpen}
          onSelect={selectSession}
          onNew={newSession}
          onDelete={deleteSession}
          onClose={() => setDrawerOpen(false)}
        />
        <main className="main">
          {error && <div className="system-line">{error}</div>}
          {events.length === 0 && !streaming ? (
            <Greeting onPick={setDraft} />
          ) : (
            <MessageStream events={events} />
          )}
          {streaming && <div className="system-line working-line">Skye is working…</div>}
          <Composer value={draft} onChange={setDraft} onSend={send} disabled={streaming} model={settings?.model} onOpenSettings={() => setPanel("settings")} />
          {pending && <PermissionDialog request={pending} onResolve={resolve} />}
        </main>
        {panel === "transcript" && <TranscriptView client={client} sessionId={currentId} />}
        {panel === "settings" && <SettingsPanel client={client} settings={settings} onSave={saveSettings} />}
      </div>
    </div>
  );
}
