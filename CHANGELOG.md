# Changelog

## Unreleased

### Added
- Verbatim extraction of the original loop/prompt/tools source into `core/` (dependency closure only — no full-tree mirror, no TUI/CLI, no heavy runtime deps): `agent/loop.ts` + `agent/query/*` (`stopHooks`, `tokenBudget`, `deps`, `config`), `services/tools/*` (real concurrency partitioning), prompt system (`constants/prompts.ts`, `context.ts`, `utils/claudemd.ts`, `utils/attachments.ts`) with Skye / Cactus AI team branding and identity block, keep-verdict tools + full Bash security stack, reactive/auto compact, fallback/retry, token-budget continuation, stop hooks.
- `core/shims/` + `core/shims/stubs/` runtime shims for dropped heavy deps (growthbook, opentelemetry, AWS/Azure Bedrock SDKs, MCP vendor tools, napi modules) — feature flags resolve off in production, no mocks outside tests.
- Inline Material Icons (`frontend/src/components/icons.tsx`).

### Changed
- Root `tsc --noEmit` is clean (0 errors); `noImplicitAny: false` matches the source build reality; `schemas/message.ts` uses permissive open types.
- Frontend: suggestion chips removed, header border-bottom removed, all UI glyphs are Material SVGs (no emoji/ASCII stand-ins).

### Fixed
- Branding consistency across generated event metadata and attribution fields (`claude_*` → `skye_*`).
