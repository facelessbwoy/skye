# Skye

Skye is an AI agent harness built by the **Cactus AI team**. Pure TypeScript, Node 18+, HTTP + SSE server. Frontend is React and talks to the harness only via `shared/` DTOs.

## Quick start

```bash
npm install
npm run dev          # starts entrypoints/server.ts on :8787
curl -X POST localhost:8787/sessions
curl -N -X POST localhost:8787/sessions/<id>/messages -H 'content-type: application/json' -d '{"prompt":"hello"}'
```

## Layout

- `core/` — harness (agent loop, tools, context, memory, server, api)
- `shared/` — DTOs shared by frontend + harness (frontend never imports `core/`)
- `frontend/` — React UI (see `frontend/AGENTS.md`)
- `types/ hooks/ query/ assistant/ components/ upstreamproxy/ bridge/` — thin shims re-exporting `core/`
- `docs/` — `ROADMAP.md` (4 phases), `PROGRESS.md`, `CHANGELOG.md`
- `EXTRACTED_CORE_LOOP_FUNCTIONING.md` — source extraction + file mapping

## Branding

All prompts, memory files, and UI copy use **Skye / Cactus AI** branding. Vendor SDKs may be used under the hood; no vendor names appear in prompts or memory directories.
