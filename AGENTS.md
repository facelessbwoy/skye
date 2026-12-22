# AGENTS.md — Skye harness

Skye by Cactus AI team. Pure TS, Node 18+. Start here: `docs/ROADMAP.md` (4 phases), `EXTRACTED_CORE_LOOP_FUNCTIONING.md` (source map).

## Map

- `entrypoints/server.ts` → `core/server/server.ts` (HTTP+SSE) → `core/agent/engine.ts` (`QueryEngine.submitMessage`, resolves model+provider from settings) → `core/agent/loop.ts` (`query`) → `core/api/provider/` bridge (folder per provider: `anthropic/`, `openai/`, `Nvidia/nvidiaNim.ts`, `google/`, shared `openaiCompatible/`) → tools via `core/tools/registry.ts` (`assembleToolPool`).
- `core/context/prompt.ts` — system prompt (Skye branding, vendor-free). `core/memory/memdir.ts` — `MEMORY.md` entrypoint, scan, relevance. `core/schemas/message.ts` — permissive message types (`Message = any`, open content blocks).
- `core/` is a **verbatim port** of the original source (dependency closure of loop/prompt/tools, line-for-line; only import paths, React/ink render stripping, and Skye branding differ). TUI/CLI layers are dropped; dropped heavy deps live behind `core/shims/` + `core/shims/stubs/` (feature-off in production, no mocks outside tests). Root `npx tsc --noEmit` must stay at 0 errors — after any tsc-affecting edit run `python3 /tmp/auto_fix.py` from the repo root until it prints `STABLE`, then re-run tsc.
- `shared/types.ts` — DTOs. Frontend imports `shared/` only.

## Rules

- Prompts/memory: never mention vendor names. SDK imports (`@anthropic-ai/sdk`) are allowed; strings are not.
- `types/ hooks/ query/ assistant/ components/ upstreamproxy/ bridge/` are thin shims — implement in `core/`, re-export.
- New tools: one file in `core/tools/`, register in `registry.ts`, `checkPermissions` must deny-by-default for destructive ops.
- Providers: one folder under `core/api/provider/` + `helpers/modelList.ts`; wire-compatible providers are presets over `openaiCompatible/`. NEVER hardcode model ids — they come from `.skye/settings.json`/`SKYE_MODEL` only; live catalogs via `helpers/modelList.ts` / `GET /models`.
- Run `npx tsc --noEmit` (root), `cd frontend && npx tsc --noEmit && npx vite build`, and `npm test` (6/6) before finishing.
