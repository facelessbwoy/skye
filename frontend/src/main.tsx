import { createRoot } from "react-dom/client";
import { App } from "./App.js";

// Tokens + base (breakpoint-agnostic), then mobile-first, then desktop overrides.
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/mobile/layout.css";
import "./styles/mobile/header.css";
import "./styles/mobile/greeting.css";
import "./styles/mobile/composer.css";
import "./styles/mobile/messages.css";
import "./styles/mobile/panels.css";
import "./styles/desktop/layout.css";
import "./styles/desktop/header.css";
import "./styles/desktop/greeting.css";
import "./styles/desktop/composer.css";
import "./styles/desktop/messages.css";
import "./styles/desktop/panels.css";

createRoot(document.getElementById("root")!).render(<App />);
