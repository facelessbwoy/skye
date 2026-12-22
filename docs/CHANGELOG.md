# CHANGELOG.md — Skye

## 0.1.0 — scaffold + Phase 1 core
- Empty TS scaffold per `PLAN.md`; thin shims for legacy dirs; Skye/Cactus AI branding; vendor-free prompts/memory; HTTP+SSE server with `QueryEngine`/`query` loop and 3 tools.

## 0.2.0 — Phases 2–3 core
- AGENTS.md hierarchy loader, attachments, compaction; memory scan/recall/extract; skills loader + bundled skills; permission engine (rules+modes); hook schemas + executor; store/transcript; analytics sink/settings/auth; output styles; MCP client; agents + subagent runner; task queue; plugin registry + trust policy. All prompts/memory vendor-free (Skye / Cactus AI).

## 0.3.0 — production hardening (no mocks)
- Real SSE permission approval flow with timeout + deny-on-disconnect; settings-driven allow/deny/ask rules wired into `hasPermissionsToUseTool`; acceptEdits/plan/dontAsk modes enforced in correct order.
- Real token streaming (text deltas) with correct message-param mapping and tool JSON schemas (new zero-dep `zodToJsonSchema`).
- Hooks (PreToolUse/PostToolUse/UserPromptSubmit) execute in loop/engine; prompt/agent hook types fail explicitly instead of silently succeeding.
- MCP client: real HTTP session handling (`mcp-session-id`, SSE-framed responses, `notifications/initialized`), stdio error propagation; MCP tools materialized as `mcp__*` and always require approval.
- OAuth refresh uses `SKYE_OAUTH_TOKEN_URL` env (no placeholder endpoints). Transcript recording fixed to use HTTP session id.
- Frontend: real SSE client, permission dialog wired to approval endpoint, vite proxy, production build verified.

## 0.4.0 — extraction completeness + tight loop
- Extraction §18 addenda: queue drain semantics, task event stream, prompt caching markers, budget continuation.
- Loop: compaction wired pre-model-call, result truncation, Stop hooks, token budget + usage accounting, abort reason, memory/skills in system prompt, prompt-cache marker, session message queue, SessionStart/SessionEnd hooks.
