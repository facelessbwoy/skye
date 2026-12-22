// Verbatim semantics from source usage: transition/terminal markers carry a reason.
export type Continue = { reason: string; [k: string]: unknown };
export type Terminal = { reason: string; turnCount?: number; [k: string]: unknown };
