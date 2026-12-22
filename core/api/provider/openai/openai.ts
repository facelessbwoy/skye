// OpenAI preset — thin config over the shared OpenAI-compatible engine.
import { openAICompatibleStream, openAICompatibleListModels } from "../openaiCompatible/engine.js";
import type { ProviderDefinition } from "../types.js";

export const openai: ProviderDefinition = {
  id: "openai",
  displayName: "OpenAI",
  defaultBaseUrl: "https://api.openai.com/v1",
  apiKeyEnv: "OPENAI_API_KEY",
  baseUrlEnv: "OPENAI_BASE_URL",
  matchesModel: (model) => /^(gpt|o\d|chatgpt|codex)/i.test(model),
  stream: openAICompatibleStream,
  listModels: openAICompatibleListModels,
};
