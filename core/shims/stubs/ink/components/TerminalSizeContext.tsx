import { createContext, useContext } from 'react';
export type TerminalSize = { columns: number; rows: number };
export const TerminalSizeContext = createContext<TerminalSize | null>(null);
export function useTerminalSizeValue(): TerminalSize {
  return useContext(TerminalSizeContext) ?? { columns: 80, rows: 24 };
}
