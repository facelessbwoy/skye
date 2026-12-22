// Archive gap: src/proactive/index.ts absent from src.zip. Feature-gated off
// (feature('PROACTIVE') || feature('KAIROS') = false).
export function isProactiveActive(): boolean { return false; }
