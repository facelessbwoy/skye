# Changelog

## Unreleased

### Added
- **Provider auto-default:** with nothing set explicitly, Skye picks the provider whose API key is configured (reported as `active` on `GET /providers`); the Settings provider select defaults to it, the model menu auto-fetches the live catalog, and picking a model saves provider+model immediately.
- Verbatim extraction of the original loop/prompt/tools source into `core/` (dependency closure only — no full-tree mirror, no TUI/CLI, no heavy runtime deps): `agent/loop.ts` + `agent/query/*` (`stopHooks`, `tokenBudget`, `deps`, `config`), `services/tools/*` (real concurrency partitioning), prompt system (`constants/prompts.ts`, `context.ts`, `utils/claudemd.ts`, `utils/attachments.ts`) with Skye / Cactus AI team branding and identity block, keep-verdict tools + full Bash security stack, reactive/auto compact, fallback/retry, token-budget continuation, stop hooks.
- `core/shims/` + `core/shims/stubs/` runtime shims for dropped heavy deps (growthbook, opentelemetry, AWS/Azure Bedrock SDKs, MCP vendor tools, napi modules) — feature flags resolve off in production, no mocks outside tests.
- Inline Material Icons (`frontend/src/components/icons.tsx`).

### Changed
- Root `tsc --noEmit` is clean (0 errors); `noImplicitAny: false` matches the source build reality; `schemas/message.ts` uses permissive open types.
- Frontend: suggestion chips removed, header border-bottom removed, all UI glyphs are Material SVGs (no emoji/ASCII stand-ins).

### Fixed
- **Non-anthropic providers no longer hit the Anthropic SDK** (user report: Nvidia key → "Could not resolve authentication method"): `QueryDeps.callModel` is now provider-routed — anthropic keeps the verbatim stack; openai/nvidia/google stream through their own adapters.
- Branding consistency across generated event metadata and attribution fields (`claude_*` → `skye_*`).
- **createSession 500 (user-reported):** bare `require()` calls (Bun-ism) crashed Node ESM at tool-pool assembly — `createRequire(import.meta.url)` injected into all 57 affected core files.
- **Session bootstrap:** real `ToolPermissionContext`, per-session `AppState`, full `QueryEngineConfig`, and `enableConfigs()` at entry.
- **Null archive-gap stubs replaced with verbatim source** (`queryContext`, message `mappers`/`systemInit`, `systemTheme`, `tasks`, `teamMemPaths`).
- **Sandbox runtime stub** implements `SandboxManager` statics; unsupported platform degrades to unsandboxed commands.
- **SSE wire mapping:** verbatim engine events (stream deltas, assistant, result) map to the shared v1 `SessionEvent` contract — full turns render in the UI. Verified end-to-end (`assistant → text → terminal: completed`); root tsc 0; `npm test` 6/6.
