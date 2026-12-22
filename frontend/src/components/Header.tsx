export function Header({ panel, onTogglePanel }: { panel: "transcript" | "settings" | null; onTogglePanel: (p: "transcript" | "settings" | null) => void }) {
  return (
    <header className="header">
      <div className="brand">
        <span className="logo">◆</span>
        <h1>Skye</h1>
        <span className="team">by Cactus AI team</span>
      </div>
      <nav>
        <button type="button" className={panel === "transcript" ? "active" : ""} onClick={() => onTogglePanel(panel === "transcript" ? null : "transcript")}>Transcript</button>
        <button type="button" className={panel === "settings" ? "active" : ""} onClick={() => onTogglePanel(panel === "settings" ? null : "settings")}>Settings</button>
      </nav>
    </header>
  );
}
