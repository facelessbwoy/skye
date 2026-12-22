export type SuggestionItem = {
  id: string;
  displayText: string;
  tag?: string;
  description?: string;
  metadata?: unknown;
  color?: any;
};
export type SuggestionType = string;
export const OVERLAY_MAX_ITEMS = 5;
