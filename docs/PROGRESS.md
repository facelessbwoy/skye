# PROGRESS.md — Skye

- [x] Extraction (`EXTRACTED_CORE_LOOP_FUNCTIONING.md`) + 4-phase roadmap (`docs/ROADMAP.md`)
- [x] Scaffold: all `PLAN.md` dirs + per-dir `README.md`, thin shims (`types/ hooks/ query/ assistant/ components/ upstreamproxy/ bridge/`), `AGENTS.md` (+`frontend/AGENTS.md`), `DEPLOYMENT.md`
- [x] Phase 1: message schemas, tool interface + registry (FileRead/FileWrite/Bash/Agent), `QueryEngine`/`query` loop, model client, HTTP+SSE server — smoke-tested end-to-end
- [x] Phase 2: AGENTS.md hierarchy loader, attachments, compaction, memory (scan/recall/extract), skills + bundled, permission engine (deny→plan→allow→bypass→tool check→acceptEdits→ask), hook schemas + command/http executor, store/transcript, analytics/settings/auth, output styles, static flags
- [x] Phase 3 core: MCP client (stdio + HTTP with `mcp-session-id` + `notifications/initialized`), MCP tool materialization (`mcp__<server>__<tool>`), agent defs + subagent runner, task queue, plugin registry + trust policy
- [x] Production hardening (no mocks outside tests): real interactive permission approval over SSE (`permission_request` → `POST /sessions/:id/permissions/:toolUseId`, 120s timeout, deny-on-disconnect), deny/allow/ask rules from `.skye/settings.json`, real streaming (text deltas + final message), zod→JSON Schema converter (zero-dep), PreToolUse/PostToolUse/UserPromptSubmit hook wiring in loop/engine, OAuth against `SKYE_OAUTH_TOKEN_URL` (no placeholder URLs), prompt/agent hooks fail explicitly, transcript keyed to HTTP session id (bugfix), API-key-missing and permission-409 error paths verified
- [x] Phase 4 (partial): frontend API layer + SSE stream parsing, `PermissionDialog`, vite dev proxy, `tsc` + `vite build` green; `deployment/render/render.yaml`, `deployment/npm`
- [ ] Phase 4: frontend expansion (session list, transcript view, settings), `shared/` contract freeze + versioning, `deployment/vercel` config, analytics sink endpoint
