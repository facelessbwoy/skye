# PROGRESS.md — Skye

- [x] Extraction (`EXTRACTED_CORE_LOOP_FUNCTIONING.md`) + 4-phase roadmap (`docs/ROADMAP.md`)
- [x] Scaffold: all `PLAN.md` dirs + `README.md` per dir, thin shims (`types/ hooks/ query/ assistant/ components/ upstreamproxy/ bridge/`), `AGENTS.md` (+frontend), `DEPLOYMENT.md`
- [x] Phase 1 core: `core/schemas/message.ts`, `core/tools/{tool,registry}.ts` (FileRead/FileWrite/Bash/Agent), `core/agent/{context,loop,engine,agents,runner}.ts`, `core/api/model.ts`, `core/server/server.ts`, `entrypoints/server.ts`, `shared/types.ts` — server smoke-tested (`/health`, `POST /sessions`)
- [x] Phase 2: context (`instructions` AGENTS.md loader, `attachments`, `compact`), memory (`memdir, paths, relevant, extract`), skills (`loader, bundled`), permissions (`engine` rules+modes), hooks (`schemas+execution`), state (`store, transcript`), services (`analytics, settings, auth`), output styles, static flags
- [x] Phase 3 (core): MCP client (stdio+HTTP/SSE), agent defs (builtin+.skye/agents), subagent runner, task queue, plugin registry + trust policy
- [ ] Phase 3 (complete): MCP tool materialization in registry, hook events in loop, plugin loaders
- [ ] Phase 4: frontend UI expansion, deployment configs (render done), shared contract freeze
