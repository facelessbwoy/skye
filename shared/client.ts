// Skye shared backend client — the ONLY way the frontend talks to the harness.
// Framework-agnostic fetch + SSE; typed against shared/types.ts.
import type {
  SessionEvent, CreateSessionResponse, SessionListResponse, TranscriptResponse,
  SettingsDTO, SettingsResponse, HealthResponse, MessageDTO,
  ProvidersResponse, ProviderInfo, ModelsResponse, ModelInfo,
} from "./types.js";

export class SkyeClient {
  constructor(private baseUrl: string = "") {}
  private url(path: string): string { return `${this.baseUrl}${path}`; }

  async health(): Promise<HealthResponse> {
    const r = await fetch(this.url("/health"));
    if (!r.ok) throw new Error(`health failed: ${r.status}`);
    return r.json() as Promise<HealthResponse>;
  }
  async createSession(): Promise<string> {
    const r = await fetch(this.url("/sessions"), { method: "POST" });
    if (!r.ok) throw new Error(`createSession failed: ${r.status}`);
    return (await r.json() as CreateSessionResponse).id;
  }
  async listSessions(): Promise<string[]> {
    const r = await fetch(this.url("/sessions"));
    if (!r.ok) throw new Error(`listSessions failed: ${r.status}`);
    return (await r.json() as SessionListResponse).sessions;
  }
  async deleteSession(id: string): Promise<void> {
    const r = await fetch(this.url(`/sessions/${id}`), { method: "DELETE" });
    if (!r.ok) throw new Error(`deleteSession failed: ${r.status}`);
  }
  async streamMessage(sessionId: string, prompt: string, onEvent: (event: SessionEvent) => void): Promise<void> {
    const res = await fetch(this.url(`/sessions/${sessionId}/messages`), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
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
  async resolvePermission(sessionId: string, toolUseId: string, behavior: "allow" | "deny"): Promise<void> {
    const r = await fetch(this.url(`/sessions/${sessionId}/permissions/${toolUseId}`), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ behavior }),
    });
    if (!r.ok) throw new Error(`resolvePermission failed: ${r.status}`);
  }
  async fetchTranscript(sessionId: string): Promise<MessageDTO[]> {
    const r = await fetch(this.url(`/sessions/${sessionId}/transcript`));
    if (!r.ok) throw new Error(`fetchTranscript failed: ${r.status}`);
    return (await r.json() as TranscriptResponse).messages;
  }
  async listProviders(): Promise<ProviderInfo[]> {
    const r = await fetch(this.url("/providers"));
    if (!r.ok) throw new Error(`listProviders failed: ${r.status}`);
    return (await r.json() as ProvidersResponse).providers;
  }
  async listModels(providerId?: string): Promise<ModelInfo[]> {
    const qs = providerId ? `?provider=${encodeURIComponent(providerId)}` : "";
    const r = await fetch(this.url(`/models${qs}`));
    if (!r.ok) throw new Error(`listModels failed: ${r.status} ${(await r.text())}`);
    return (await r.json() as ModelsResponse).models;
  }
  async getSettings(): Promise<SettingsDTO> {
    const r = await fetch(this.url("/settings"));
    if (!r.ok) throw new Error(`getSettings failed: ${r.status}`);
    return (await r.json() as SettingsResponse).settings;
  }
  async updateSettings(patch: Partial<SettingsDTO>): Promise<SettingsDTO> {
    const r = await fetch(this.url("/settings"), {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!r.ok) throw new Error(`updateSettings failed: ${r.status}`);
    return (await r.json() as SettingsResponse).settings;
  }
}
