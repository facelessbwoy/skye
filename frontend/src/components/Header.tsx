import { MenuIcon, LogoIcon } from "./icons.js";

export function Header({ panel, onTogglePanel, onToggleSessions }: {
  panel: "transcript" | "settings" | null;
  onTogglePanel: (p: "transcript" | "settings" | null) => void;
  onToggleSessions: () => void;
}) {
  return (
    <header className="header">
      <div className="brand">
        <button type="button" className="menu-btn" aria-label="Sessions" onClick={onToggleSessions}><MenuIcon /></button>
        <span className="logo"><LogoIcon /></span>
        <h1>Skye</h1>
        <span className="team">by Cactus AI team</span>
      </div>
      <nav>
        <button type="button" className={`nav-btn${panel === "transcript" ? " active" : ""}`} onClick={() => onTogglePanel(panel === "transcript" ? null : "transcript")}>
          Transcript
        </button>
        <button type="button" className={`nav-btn${panel === "settings" ? " active" : ""}`} onClick={() => onTogglePanel(panel === "settings" ? null : "settings")}>
          Settings
        </button>
      </nav>
    </header>
  );
}
