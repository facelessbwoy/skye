# ROADMAP.md — Skye (4 phases)

Source analysis: `EXTRACTED_CORE_LOOP_FUNCTIONING.md`. Target structure: `PLAN.md`. Runtime: Node 18+ TS, no Bun, no TUI. Frontend (`frontend/`) consumes `shared/` only, never `core/` directly.

## Phase 1 — Headless core loop + HTTP server

- `core/schemas/message.ts` (author missing `types/message.ts`, D1), `core/tools/tool.ts`, `core/tools/registry.ts`, `core/tools/{orchestration,execution,streaming}.ts` (from `services/tools/*`).
- Tools: `Bash, FileRead, FileEdit, FileWrite, Glob, Grep, WebFetch, WebSearch, TodoWrite` (1 file each, no `UI.tsx`).
- `core/agent/{engine,loop,config,deps,stopHooks,tokenBudget,input,queue}.ts` (from `QueryEngine.ts`, `query.ts`, `query/*`, `processUserInput`, `messageQueueManager`).
- `core/api/{model,client,errors,retry,usage,models}.ts` (from `services/api/claude.ts` etc.); `core/state/{session,store,transcript,fileCache}.ts`; `bootstrap/init.ts` (from `entrypoints/init.ts`).
- `core/server/{server,routes,sse,auth}.ts` + `entrypoints/server.ts`: `POST /sessions`, `POST /sessions/:id/messages`, `GET /sessions/:id/stream` (SSE), `GET /sessions/:id/transcript`. Auth: API key → `ToolPermissionContext.mode`. `ask` → SSE `permission_request` (frontend approves) or `deny` in headless.
- `shared/{types,events}.ts`. Exit: `curl` → SSE stream → tool calls → final text, transcript resumable.

## Phase 2 — Context, memory, skills, security

- `core/context/{prompt,system,instructions,queryContext,attachments,messages,compact,microcompact}.ts` (from `constants/prompts.ts`, `context.ts`, `utils/claudemd.ts` + `AGENTS.md` support, `utils/queryContext.ts`, `utils/attachments.ts`, `services/compact/*`).
- `core/memory/{memdir,paths,scan,relevant,types,age,extract,session}.ts` (from `memdir/*`, `services/extractMemories/*`, `services/SessionMemory/*`).
- `core/skills/{loader,bundled,skillTool}.ts` (from `skills/*`, `tools/SkillTool/`); `core/outputStyles/loader.ts`.
- `core/permissions/{engine,rules,classifier,filesystem,canUseTool}.ts` (from `utils/permissions/*`, `hooks/useCanUseTool.tsx` de-Reactified); `core/plugins/hooks.ts` + `core/schemas/hooks.ts` (from `utils/hooks.ts`, `schemas/hooks.ts`).
- `core/services/{analytics,settings,auth}.ts` (analytics = `attachAnalyticsSink` interface only; flags = static config).
- Exit: full system prompt (static+dynamic sections), `AGENTS.md` hierarchy, auto-memory recall/write, skills listed/invoked, permission rules enforced server-side.

## Phase 3 — Agents, MCP, plugins, tasks

- `core/tools/mcp/{types,config,client,auth}.ts` (from `services/mcp/*`, stdio/HTTP/SSE only) + `core/tools/{mcpTool,listResources,readResource,toolSearch}.ts`.
- `core/agent/{agents,runner,fork,builtin,commands}.ts` (from `tools/AgentTool/*`, `commands.ts` type+registry); `core/tasks/{task,localAgent,localShell}.ts` (from `Task.ts`, `tasks/*`); `core/coordinator/mode.ts`.
- `core/plugins/{builtin,loader,agents,commands,hooks,outputStyles,mcp}.ts` (from `plugins/*`, `utils/plugins/*` core loaders; no marketplace auto-update). Own plugin auth: `isSourceAdminTrusted` + `isRestrictedToPluginOnly` policy; MCP auth per-server OAuth/API key.
- Keep Anthropic bundled skills (`skills/bundled/*`); keep no-auth MCP connectors only (stdio/HTTP public servers). Drop: `upstreamproxy/`, `bridge/`, `assistant/`, `server/DirectConnect`, XAA, IDE transports.
- Exit: subagents (`AgentTool` → recursive `query()`), background tasks, MCP tools in `assembleToolPool`, plugin skills/hooks/MCP loaded cache-only at startup.

## Phase 4 — Frontend, shared contract, deployment

- `frontend/` (React+Vite, per-component files): session list, message stream (SSE), tool-call cards, permission-approval dialog, transcript view, settings. Consumes `shared/` DTOs only.
- `shared/` frozen contract: `Message, ToolCall, PermissionRequest, SessionEvent, Skill, AgentDefinition`. Versioned; `core/api/types.ts` maps internal `SDKMessage` → shared events.
- `deployment/{render,vercel,npm}/` + `docs/{PROGRESS,CHANGELOG}.md` + `AGENTS.md` (frontend + harness maps). Analytics sink → own endpoint; GrowthBook → env/static flags.
- Exit: deployed HTTP product; `frontend/` never imports `core/`; `core/` never imports `frontend/`.
