const CHIPS: { label: string; prompt: string }[] = [
  { label: "Build a website", prompt: "Build me a simple website: " },
  { label: "Write or edit", prompt: "Help me write or edit: " },
  { label: "Search the web", prompt: "Find information about: " },
  { label: "Plan a project", prompt: "Make me a step-by-step plan for: " },
  { label: "Ask a question", prompt: "" },
];

export function SuggestionChips({ onPick }: { onPick: (prompt: string) => void }) {
  return (
    <div className="chips">
      {CHIPS.map((c) => (
        <button key={c.label} type="button" className="chip" onClick={() => onPick(c.prompt)}>
          {c.label}
        </button>
      ))}
    </div>
  );
}
