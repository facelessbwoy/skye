// Archive gap: source file absent from src.zip. Feature-gated off (feature('CONTEXT_COLLAPSE')=false).
export function isContextCollapseEnabled(): boolean { return false; }
export function isWithheldPromptTooLong(_message?: unknown, ..._rest: any[]): boolean { return false; }
export async function applyCollapsesIfNeeded(messages: unknown[], _toolUseContext: unknown, _querySource: string): Promise<{ messages: unknown[] }> {
  return { messages };
}
export function recoverFromOverflow(messages: unknown[], _querySource: string): { committed: number; messages: unknown[] } {
  return { committed: 0, messages };
}

// Auto-added for missing archive exports.
export const resetContextCollapse: any = (..._a: any[]) => undefined;
