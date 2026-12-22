// NVIDIA NIM preset — NVIDIA-hosted endpoints (integrate.api.nvidia.com), OpenAI-compatible wire.
// No model-family inference: NIM serves many families, so provider is selected explicitly via
// settings.provider / SKYE_PROVIDER. Model ids are never hardcoded — query helpers/modelList.ts.
import { openAICompatibleStream, openAICompatibleListModels } from "../openaiCompatible/engine.js";
import type { ProviderDefinition } from "../types.js";

export const nvidiaNim: ProviderDefinition = {
  id: "nvidia",
  displayName: "NVIDIA NIM",
  defaultBaseUrl: "https://integrate.api.nvidia.com/v1",
  apiKeyEnv: "NVIDIA_API_KEY",
  baseUrlEnv: "NVIDIA_BASE_URL",
  stream: openAICompatibleStream,
  listModels: openAICompatibleListModels,
};
