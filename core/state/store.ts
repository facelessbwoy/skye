// Skye store — createStore + AppState (from state/store.ts + AppStateStore.ts).
import type { ToolPermissionContext } from "../agent/context.js";

export type AppState = { toolPermissionContext: ToolPermissionContext; model: string; cwd: string; totalCostUSD: number; totalInputTokens: number; totalOutputTokens: number };
export type Store<T> = { getState: () => T; setState: (f: (prev: T) => T) => void; subscribe: (l: () => void) => () => void };
export function createStore<T>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  return { getState: () => state, setState: (f) => { const next = f(state); if (Object.is(next, state)) return; state = next; for (const l of listeners) l(); }, subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; } };
}
export function getDefaultAppState(cwd: string, model: string): AppState {
  return { toolPermissionContext: { mode: "default", additionalWorkingDirectories: new Map(), alwaysAllowRules: [], alwaysDenyRules: [], alwaysAskRules: [], isBypassPermissionsModeAvailable: false }, model, cwd, totalCostUSD: 0, totalInputTokens: 0, totalOutputTokens: 0 };
}
