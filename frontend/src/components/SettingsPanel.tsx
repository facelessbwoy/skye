import { useEffect, useState } from "react";
import type { SettingsDTO } from "../../../shared/types.js";

export function SettingsPanel({ settings, onSave }: { settings: SettingsDTO | null; onSave: (patch: Partial<SettingsDTO>) => Promise<void> }) {
  const [model, setModel] = useState("");
  const [mode, setMode] = useState<string>("default");
  const [budget, setBudget] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!settings) return;
    setModel(settings.model ?? "");
    setMode(settings.permissionMode ?? "default");
    setBudget(settings.tokenBudget != null ? String(settings.tokenBudget) : "");
  }, [settings]);
  async function save() {
    setSaved(false); setError(null);
    try {
      await onSave({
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
        Model
        <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="claude-sonnet-4-5" />
      </label>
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
      <p className="hint">Rules (allow/deny/ask) are edited in <code>.skye/settings.json</code>.</p>
    </div>
  );
}
