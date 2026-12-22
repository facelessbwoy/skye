# npm — Skye package

Publish from the repo root (the package is `skye`, built output in `dist/`):

```bash
npm run build          # tsc → dist/
npm publish            # root package.json ships dist/ + README.md
```

Consumers: `npm i skye` then run the harness entry (`dist/entrypoints/server.js`). Set `ANTHROPIC_API_KEY`, optional `SKYE_MODEL`, `SKYE_MEMORY_DIR`, `SKYE_ANALYTICS_URL`, `PORT`.
