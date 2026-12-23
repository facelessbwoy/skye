import { useEffect, useRef, useState } from "react";
import type { SkyeClient } from "../../../shared/client.js";

// Fetches the provider's live model catalog — model ids are never hardcoded anywhere in Skye.
// Auto-loads on mount (and whenever the provider changes) so the menu is ready to pick from;
// picking a catalog entry fires onSelect so callers can persist immediately.
export function ModelPicker({ client, provider, value, onChange, onSelect }: {
  client: SkyeClient;
  provider?: string;
  value: string;
  onChange: (model: string) => void;
  onSelect?: (model: string) => void;
}) {
  const [models, setModels] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const loadedFor = useRef<string | null | undefined>(undefined);
  async function load() {
    setLoading(true);
    setError(null);
    try {
      const list = await client.listModels(provider);
      setModels(list.map((m) => m.id));
      loadedFor.current = provider ?? null;
      if (list.length === 0) setError("Provider returned no models");
    } catch (e) { setError(String(e)); } finally { setLoading(false); }
  }
  // Auto-fetch: once per provider, on mount and on provider change.
  useEffect(() => {
    if (loadedFor.current === (provider ?? null)) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider]);
  return (
    <div className="model-picker">
      <div className="model-picker-row">
        <input
          list="skye-model-options"
          value={value}
          onChange={(e) => {
            const v = e.target.value;
            onChange(v);
            if (models.includes(v)) onSelect?.(v);
          }}
          placeholder={loading ? "loading models…" : "model id (pick from list)"}
        />
        <button type="button" onClick={load} disabled={loading}>{loading ? "…" : "↻"}</button>
      </div>
      <datalist id="skye-model-options">
        {models.map((m) => <option key={m} value={m} />)}
      </datalist>
      {error && <p className="system-line">{error}</p>}
      {!error && models.length > 0 && <p className="hint">{models.length} models available</p>}
    </div>
  );
}
