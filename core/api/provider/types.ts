// Skye provider contract — internal schema (core/schemas/message.ts) is the neutral wire format;
// adapters translate ONLY at this boundary.
import type { AssistantMessage } from "../../schemas/message.js";

export type ToolSpec = { name: string; description: string; inputSchema: Record<string, unknown> };
export type SkyeModelRequest = { model: string; system: string[]; messages: import("../../schemas/message.js").Message[]; tools: ToolSpec[]; maxTokens?: number; signal: AbortSignal };
export type SkyeModelEvent = { type: "text_delta"; text: string } | { type: "message"; message: AssistantMessage };
export type ProviderModel = { id: string; ownedBy?: string; description?: string };
export type ProviderConfig = { baseUrl: string; apiKey?: string; headers?: Record<string, string> };
export type ProviderDefinition = {
  id: string;
  displayName: string;
  defaultBaseUrl: string;
  apiKeyEnv?: string;
  baseUrlEnv?: string;
  /** Family-prefix heuristic for auto-detection only — never pins a specific model id. */
  matchesModel?(model: string): boolean;
  stream(request: SkyeModelRequest, config: ProviderConfig): AsyncGenerator<SkyeModelEvent>;
  listModels(config: ProviderConfig): Promise<ProviderModel[]>;
};
