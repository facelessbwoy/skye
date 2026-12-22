import { ArrowDropDownIcon } from "./icons.js";
// Shows the active model (from settings — never hardcoded); click opens Settings.
export function ModelChip({ model, onOpenSettings }: { model?: string; onOpenSettings: () => void }) {
  return (
    <button type="button" className="model-chip" title={model ? `Model: ${model}` : "No model configured — open settings"} onClick={onOpenSettings}>
      <span className="model-chip-label">{model ?? "set model"}</span>
      <span className="caret"><ArrowDropDownIcon /></span>
    </button>
  );
}
