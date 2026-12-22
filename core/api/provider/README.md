# core/api/provider — multi-provider bridge

Each provider lives in its own folder; adapters translate ONLY between the wire format and Skye's internal schema (`core/schemas/message.ts`). Model ids are never hardcoded — resolve via settings/env, list live catalogs via `helpers/modelList.ts`.

- `types.ts` — `ProviderDefinition` (stream + listModels), `SkyeModelRequest/Event`, `ToolSpec`
- `registry.ts` — explicit folder imports; `resolveModelProvider(settings)` (settings.provider → SKYE_PROVIDER → family-prefix inference → helpful error)
- `errors.ts` — `ProviderError` + retryable status classification; `sse.ts` — shared SSE reader
- `openaiCompatible/` — shared Chat Completions translator + engine + `helpers/modelList.ts` (`GET /models`)
- `openai/` — preset (api.openai.com); `Nvidia/` — NVIDIA-hosted NIM preset (`integrate.api.nvidia.com/v1`, explicit provider selection); `anthropic/` — SDK adapter; `google/` — Gemini native REST
- Every folder has `helpers/modelList.ts` exposing `listModels(config)`

Config: `.skye/settings.json` `{model, provider, providers: {<id>: {baseUrl, apiKeyEnv}}}` or env (`SKYE_MODEL`, `SKYE_PROVIDER`, `<PROVIDER>_API_KEY`, `<PROVIDER>_BASE_URL`). HTTP: `GET /providers`, `GET /models?provider=`.
