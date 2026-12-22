# DEPLOYMENT.md — Skye

- `deployment/render/` — Render service (Node 18, `npm run start`).
- `deployment/vercel/` — Vercel (frontend static + serverless harness entry).
- `deployment/npm/` — npm package (`skye`) publishing `dist/`.

Env: `ANTHROPIC_API_KEY` (SDK key), `SKYE_MODEL`, `SKYE_MEMORY_DIR`, `PORT`.
