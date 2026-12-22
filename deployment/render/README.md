# Render — Skye harness

`render.yaml` at this directory's root defines the web service:

- build: `npm ci && npm run build`
- start: `npm start` (runs `dist/entrypoints/server.js`)
- env: `ANTHROPIC_API_KEY` (secret), `SKYE_MODEL`, `PORT` (10000)

The harness serves the shared contract (`/health`, `/sessions*`, `/settings`) with CORS enabled — point the frontend's `VITE_SKYE_HARNESS_URL` at this service.
