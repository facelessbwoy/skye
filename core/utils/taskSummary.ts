// Archive gap: source file absent from src.zip. Feature-gated off (feature('BG_SESSIONS')=false).
export function shouldGenerateTaskSummary(): boolean { return false; }
export function maybeGenerateTaskSummary(_opts: unknown): void {}
