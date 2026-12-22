import { useState } from "react";
import { CheckIcon, CloseIcon, RefreshIcon, ExpandMoreIcon, ChevronRightIcon } from "./icons.js";

export function ToolCallCard({ name, input, result, isError }: {
  name: string;
  input: Record<string, unknown>;
  result?: string;
  isError?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`tool-card ${isError ? "error" : result ? "done" : "pending"}`}>
      <button type="button" className="tool-head" onClick={() => setOpen(!open)}>
        <span className="tool-status">{isError ? <CloseIcon /> : result ? <CheckIcon /> : <RefreshIcon />}</span>
        <span className="tool-name">{name}</span>
        <span className="tool-chevron">{open ? <ExpandMoreIcon /> : <ChevronRightIcon />}</span>
      </button>
      {open && (
        <div className="tool-body">
          <pre>{JSON.stringify(input, null, 2)}</pre>
          {result !== undefined && <pre className={isError ? "result error" : "result"}>{result.slice(0, 4000)}</pre>}
        </div>
      )}
    </div>
  );
}
