# AGENTS.md — Skye frontend

React UI for Skye (Cactus AI team). Start: `src/App.tsx`, `src/components/`.

## Rules

- Import DTOs from `../shared/types` only. Never import `core/` or harness internals.
- One component per file in `src/components/`, reusable + composable. No vendor branding in copy — Skye / Cactus AI only.
- Talk to harness via HTTP+SSE: `POST /sessions`, `POST /sessions/:id/messages` (SSE stream).
