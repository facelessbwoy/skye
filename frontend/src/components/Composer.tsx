import { ModelChip } from "./ModelChip.js";
import { ArrowUpwardIcon } from "./icons.js";

export function Composer({ value, onChange, onSend, disabled, model, onOpenSettings }: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  disabled?: boolean;
  model?: string;
  onOpenSettings: () => void;
}) {
  return (
    <div className="composer-wrap">
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim() && !disabled) onSend();
        }}
      >
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Ask Skye anything…"
          aria-label="Message"
        />
        <ModelChip model={model} onOpenSettings={onOpenSettings} />
        <button type="submit" className="send-btn" disabled={disabled || !value.trim()} aria-label="Send">
          <ArrowUpwardIcon />
        </button>
      </form>
    </div>
  );
}
