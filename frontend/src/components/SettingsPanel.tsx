import { useEffect, useState } from "react";
import type { SettingsDTO, ProviderInfo } from "../../../shared/types.js";
import type { SkyeClient } from "../../../shared/client.js";
import { ModelPicker } from "./ModelPicker.js";

export function SettingsPanel({ client, settings, onSave }: { client: SkyeClient; settings: SettingsDTO | null; onSave: (patch: Partial<SettingsDTO>) => Promise<void> }) {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [provider, setProvider] = useState<string>("");
  const [model, setModel] = useState("");
  const [mode, setMode] = useState<string>("default");
  const [budget, setBudget] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    client.listProviders().then(setProviders).catch((e: unknown) => setError(String(e)));
  }, [client]);
  useEffect(() => {
    if (!settings) return;
    // Default to the provider whose key is configured (GET /providers marks it active)
    // so the model menu auto-fetches without any provider picking.
    const activeId = providers.find((p) => p.active)?.id ?? "";
    setProvider(settings.provider ?? activeId);
    setModel(settings.model ?? "");
    setMode(settings.permissionMode ?? "default");
    setBudget(settings.tokenBudget != null ? String(settings.tokenBudget) : "");
  }, [settings, providers]);
  async function save() {
    setSaved(false); setError(null);
    try {
      await onSave({
        provider: provider || undefined,
        model: model || undefined,
        permissionMode: mode as SettingsDTO["permissionMode"],
        tokenBudget: budget ? Number(budget) : undefined,
      });
      setSaved(true);
    } catch (e) { setError(String(e)); }
  }
  return (
    <div className="panel">
      <h2>Settings</h2>
      <label>
        Provider
        <select value={provider} onChange={(e) => setProvider(e.target.value)}>
          <option value="">auto (infer from model)</option>
          {providers.map((p) => (
            <option key={p.id} value={p.id}>{p.displayName}{p.configured ? "" : " — key missing"}</option>
          ))}
        </select>
      </label>
      <label>Model</label>
      <ModelPicker
        client={client}
        provider={provider || undefined}
        value={model}
        onChange={setModel}
        onSelect={(m) => {
          // Picking from the auto-fetched menu persists provider+model immediately.
          setModel(m);
          void onSave({ provider: provider || undefined, model: m }).then(() => setSaved(true)).catch((e: unknown) => setError(String(e)));
        }}
      />
      <label>
        Permission mode
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="default">default</option>
          <option value="acceptEdits">acceptEdits</option>
          <option value="plan">plan</option>
          <option value="dontAsk">dontAsk</option>
          <option value="bypassPermissions">bypassPermissions</option>
        </select>
      </label>
      <label>
        Token budget (per session, optional)
        <input value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 200000" inputMode="numeric" />
      </label>
      <button type="button" className="primary" onClick={save}>Save settings</button>
      {saved && <p className="ok">Saved.</p>}
      {error && <p className="system-line">{error}</p>}
      <p className="hint">Rules (allow/deny/ask) and per-provider base URLs are edited in <code>.skye/settings.json</code>.</p>
    </div>
  );
}
