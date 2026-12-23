// Skye provider registry — explicit folder imports (no fs scanning), resolution + model/provider config.
// Model ids are NEVER hardcoded: they come from settings.model or SKYE_MODEL only.
import { anthropic } from "./anthropic/anthropic.js";
import { openai } from "./openai/openai.js";
import { nvidiaNim } from "./Nvidia/nvidiaNim.js";
import { google } from "./google/google.js";
import type { ProviderDefinition, ProviderConfig } from "./types.js";
import type { Settings } from "../../services/settings.js";

export const PROVIDERS: ProviderDefinition[] = [anthropic, openai, nvidiaNim, google];

export function getProvider(id: string): ProviderDefinition | undefined { return PROVIDERS.find((p) => p.id === id); }
export function inferProvider(model: string): ProviderDefinition | undefined { return PROVIDERS.find((p) => p.matchesModel?.(model)); }

export function providerConfigFor(def: ProviderDefinition, settings: Settings): ProviderConfig {
  const custom = settings.providers?.[def.id];
  const baseUrl = custom?.baseUrl ?? (def.baseUrlEnv ? process.env[def.baseUrlEnv] : undefined) ?? def.defaultBaseUrl;
  const apiKeyEnv = custom?.apiKeyEnv ?? def.apiKeyEnv;
  const apiKey = apiKeyEnv ? process.env[apiKeyEnv] : undefined;
  return { baseUrl, apiKey };
}

function providerKeyConfigured(p: ProviderDefinition): boolean {
  return !p.apiKeyEnv || !!process.env[p.apiKeyEnv];
}

/** Provider whose API key is actually configured — the app's default when nothing is set explicitly. */
export function inferProviderFromEnv(): string | undefined {
  return PROVIDERS.find(p => providerKeyConfigured(p))?.id;
}

/**
 * Active provider id: explicit settings.provider → SKYE_PROVIDER → model-family
 * prefix (only if that provider's key is configured) → first provider with a key.
 * Never returns a provider we cannot authenticate against.
 */
export function resolveActiveProviderId(settings: Settings): string | undefined {
  const model = settings.model ?? process.env.SKYE_MODEL;
  const prefixed = model ? inferProvider(model) : undefined;
  return (
    settings.provider ??
    process.env.SKYE_PROVIDER ??
    (prefixed && providerKeyConfigured(prefixed) ? prefixed.id : undefined) ??
    inferProviderFromEnv()
  );
}

export type ResolvedModelProvider = { model: string; provider: ProviderDefinition; config: ProviderConfig };

export function resolveProviderById(id: string, settings: Settings): { provider: ProviderDefinition; config: ProviderConfig } {
  const provider = getProvider(id);
  if (!provider) throw new Error(`Unknown provider '${id}'. Available: ${PROVIDERS.map((p) => p.id).join(", ")}`);
  return { provider, config: providerConfigFor(provider, settings) };
}

export function resolveModelProvider(settings: Settings): ResolvedModelProvider {
  const model = settings.model ?? process.env.SKYE_MODEL;
  if (!model) throw new Error("No model configured: set .skye/settings.json {\"model\": ...} or SKYE_MODEL (never hardcoded in Skye)");
  const providerId = resolveActiveProviderId(settings);
  if (!providerId) throw new Error(`No provider configured: set an API key (${PROVIDERS.map((p) => p.apiKeyEnv).filter(Boolean).join(", ")}), or .skye/settings.json {"provider": ...}, or SKYE_PROVIDER (providers: ${PROVIDERS.map((p) => p.id).join(", ")})`);
  const { provider, config } = resolveProviderById(providerId, settings);
  return { model, provider, config };
}
