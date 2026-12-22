# AGENTS.md — Skye harness

Skye by Cactus AI team. Pure TS, Node 18+. Start here: `docs/ROADMAP.md` (4 phases), `EXTRACTED_CORE_LOOP_FUNCTIONING.md` (source map).

## Map

- `entrypoints/server.ts` → `core/server/server.ts` (HTTP+SSE) → `core/agent/engine.ts` (`QueryEngine.submitMessage`) → `core/agent/loop.ts` (`query`) → `core/api/model.ts` (`streamModel`) → tools via `core/tools/registry.ts` (`assembleToolPool`).
- `core/context/prompt.ts` — system prompt (Skye branding, vendor-free). `core/memory/memdir.ts` — `MEMORY.md` entrypoint, scan, relevance. `core/schemas/message.ts` — message zod schemas.
- `shared/types.ts` — DTOs. Frontend imports `shared/` only.

## Rules

- Prompts/memory: never mention vendor names. SDK imports (`@anthropic-ai/sdk`) are allowed; strings are not.
- `types/ hooks/ query/ assistant/ components/ upstreamproxy/ bridge/` are thin shims — implement in `core/`, re-export.
- New tools: one file in `core/tools/`, register in `registry.ts`, `checkPermissions` must deny-by-default for destructive ops.
- Run `npm run typecheck` before finishing.
