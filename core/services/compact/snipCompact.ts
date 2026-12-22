// Archive gap: source file absent from src.zip. Feature-gated off (feature('HISTORY_SNIP')=false).
export function snipCompactIfNeeded(messages: unknown[], _opts?: any): { messages: unknown[]; tokensFreed: number; boundaryMessage?: unknown } {
  return { messages, tokensFreed: 0 };
}

// Auto-added for missing archive exports.
export const SNIP_NUDGE_TEXT: any = (..._a: any[]) => undefined;
export const isSnipRuntimeEnabled: any = (..._a: any[]) => undefined;
export const shouldNudgeForSnips: any = (..._a: any[]) => undefined;
