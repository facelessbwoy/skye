import { useState } from "react";
import type { SkyeClient } from "../../../shared/client.js";

// Fetches the provider's live model catalog — model ids are never hardcoded anywhere in Skye.
export function ModelPicker({ client, provider, value, onChange }: {
  client: SkyeClient;
  provider?: string;
  value: string;
  onChange: (model: string) => void;
}) {
  const [models, setModels] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  async function load() {
    setLoading(true);
    setError(null);
    try {
      const list = await client.listModels(provider);
      setModels(list.map((m) => m.id));
      if (list.length === 0) setError("Provider returned no models");
    } catch (e) { setError(String(e)); } finally { setLoading(false); }
  }
  return (
    <div className="model-picker">
      <div className="model-picker-row">
        <input list="skye-model-options" value={value} onChange={(e) => onChange(e.target.value)} placeholder="model id (fetch from provider)" />
        <button type="button" onClick={load} disabled={loading}>{loading ? "…" : "Fetch models"}</button>
      </div>
      <datalist id="skye-model-options">
        {models.map((m) => <option key={m} value={m} />)}
      </datalist>
      {error && <p className="system-line">{error}</p>}
      {!error && models.length > 0 && <p className="hint">{models.length} models available</p>}
    </div>
  );
}
