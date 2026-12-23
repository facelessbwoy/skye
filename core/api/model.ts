// Skye model layer — provider-neutral helpers. Streaming lives in core/api/provider/*.
import type { Tools } from "../tools/tool.js";
import { zodToJsonSchema } from "../utils/zodToJsonSchema.js";
import type { ToolSpec } from "./provider/types.js";

export type { SkyeModelRequest, SkyeModelEvent, ToolSpec, ProviderDefinition, ProviderConfig, ProviderModel } from "./provider/types.js";
export { resolveModelProvider, resolveProviderById, PROVIDERS, getProvider, inferProvider } from "./provider/registry.js";
export { ProviderError } from "./provider/errors.js";

/** Build provider-neutral tool specs (JSON Schema) from the Skye tool registry. */
export async function buildToolSpecs(tools: Tools): Promise<ToolSpec[]> {
  return Promise.all(tools.map(async (t) => ({
    name: t.name,
    description: await t.description({} as never, { isNonInteractiveSession: true, toolPermissionContext: {} as never, tools: [] as never }),
    inputSchema: (t.inputJSONSchema ?? zodToJsonSchema(t.inputSchema)) as Record<string, unknown>,
  })));
}
