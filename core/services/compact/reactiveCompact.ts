// Archive gap: source file absent from src.zip. Feature-gated off by default (feature('REACTIVE_COMPACT')=false),
// so these implement exactly the original feature-off behavior.
export function isReactiveCompactEnabled(): boolean { return false; }
export function isWithheldPromptTooLong(_message: unknown): boolean { return false; }
export function isWithheldMediaSizeError(_message: unknown): boolean { return false; }
export async function tryReactiveCompact(..._args: unknown[]): Promise<null> { return null; }
