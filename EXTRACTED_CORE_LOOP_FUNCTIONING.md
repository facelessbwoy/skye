# EXTRACTED_CORE_LOOP_FUNCTIONING.md — Skye Harness Extraction

Source: `PLAN.zip` → `src.zip` → `src/` (Claude Code harness, Bun/TS). Verified: 1,902 files, 512,664 LOC (`.ts`/`.tsx`), 30.4 MB uncompressed. Claim in `First Plan.md` of ~19,000 files is incorrect; LOC claim is accurate.

## 0. Discrepancies / blockers (raise before build)

| # | Discrepancy | Impact |
|---|---|---|
| D1 | `src/types/message.ts` **missing** from zip. ~all modules import `Message, UserMessage, AssistantMessage, SystemMessage, AttachmentMessage, ProgressMessage, StreamEvent, TombstoneMessage, ToolUseSummaryMessage` from `./types/message.js`. No definition exists in archive. | Cannot compile as-is. Skye must author `core/schemas/message.ts` (zod) from usages in `utils/messages.ts`, `query.ts`, `QueryEngine.ts`. |
| D2 | Runtime is **Bun-only**: `bun:bundle` `feature()` dead-code elimination, `Bun` globals, `src/` path alias, `USER_TYPE=ant` gates. No `package.json`, no `tsconfig.json` in zip. | Skye targets Node 18+ (see `tools.ts:assembleToolPool` comment). Replace `feature()` with env/config flags; replace `src/` alias with relative/`@skye/*`. |
| D3 | `src/main.tsx` (4,683 lines) + `src/ink/` (96 files) + `src/components/` (389 files, 81k LOC) + `src/screens/`, `src/vim/`, `src/keybindings/`, `src/voice/`, `src/buddy/` are **TUI-only**, not harness. | Eliminate entirely for HTTP-server Skye (see §14). |
| D4 | `src/types/generated/events_mono/**` (protobuf-generated analytics) + GrowthBook/Statsig + Datadog + `USER_TYPE=ant` branches are Anthropic-internal. | Strip; keep `logEvent` interface only (see §12). |
| D5 | `src/commands/` (207 files) are slash-command TUI commands (`/clear`, `/plugin`, …). Core loop only needs `Command` type + `processSlashCommand` dispatch. | Keep type + registry; drop 207 implementations, re-add as HTTP endpoints. |
| D6 | `PLAN.md` structure vs `First Plan.md` focus list diverge (e.g. `PLAN.md` has `core/server/`, `core/api/`, `shared/`; source has `server/` (3 files, DirectConnect only), no `core/api/`). | Mapping in §15 reconciles both; `core/api/` = new, `core/server/` = new HTTP layer. |

## 1. Entry & bootstrap

- `src/main.tsx` — CLI arg parsing (commander), `init()` call, REPL launch (`replLauncher.tsx`), `-p` print mode (`cli/print.ts`). **Drop**; replace with `entrypoints/server.ts` (HTTP).
- `src/entrypoints/init.ts:57` `init()` (memoized) — `enableConfigs()`, `applySafeConfigEnvironmentVariables()`, CA certs, mTLS, proxy, telemetry init, graceful shutdown, `initUpstreamProxy()`, LSP shutdown registration. **Keep** as `bootstrap/init.ts`, minus TUI/trust-dialog/MDM/keychain-prefetch.
- `src/entrypoints/cli.tsx`, `entrypoints/mcp.ts`, `entrypoints/sdk/*` — CLI/MCP-stdio/SDK entrypoints. **Drop**; Skye uses HTTP + optional MCP client only.
- `src/setup.ts:56` `setup()` — one-time install/onboarding. **Drop** (server has no onboarding wizard).
- `src/bootstrap/state.ts` — global singleton `State` (sessionId, cwd, projectRoot, cost/usage counters, model overrides, token budget, stats store, OTel meter). Comment: `DO NOT ADD MORE STATE HERE`. **Keep** as `core/state/session.ts` (per-session instance, not process-global — see §6).

## 2. Core agentic loop (authoritative)

Two layers. `QueryEngine` = session/turn lifecycle. `query()` = per-turn tool loop.

### 2.1 `QueryEngine.submitMessage(prompt, opts)` — `src/QueryEngine.ts:184,1295 lines`

One `QueryEngine` per conversation. Owns `mutableMessages: Message[]`, `abortController`, `permissionDenials`, `totalUsage`, `readFileState: FileStateCache`, `discoveredSkillNames`, `loadedNestedMemoryPaths`.

Flow per turn:
1. `setCwd(cwd)`; wrap `canUseTool` to record denials.
2. `fetchSystemPromptParts()` → `{defaultSystemPrompt, userContext, systemContext}` (see §3). Assemble `systemPrompt = [custom ?? default, memoryMechanics?, append?]`.
3. Build `ProcessUserInputContext` (first pass, `setMessages` writes back to `mutableMessages`).
4. `handleOrphanedPermission()` once per engine lifetime.
5. `processUserInput({input: prompt, mode:'prompt', querySource:'sdk'})` → `{messages, shouldQuery, allowedTools, model, resultText}`. Push to `mutableMessages`. `recordTranscript()` **before** API call (resumability if killed mid-request).
6. Rebuild context (second pass, no-op `setMessages`) to pick up slash-command mutations.
7. `getSlashCommandToolSkills(cwd)` + `loadAllPluginsCacheOnly()` in parallel. Yield `buildSystemInitMessage({tools, mcpClients, model, permissionMode, commands, agents, skills, plugins})`.
8. If `!shouldQuery` (local slash command): yield command output as SDK replay messages; return.
9. `yield* ask({...})` — delegates to `query()` (see §2.2), normalizes to `SDKMessage`, accumulates usage, handles snip-compaction replay, orphaned permissions.

`ask()` (`QueryEngine.ts:1186`) is the SDK-facing generator; `QueryEngine` class is the REPL/SDK-shared extraction. Skye keeps **class only**, drops `ask()` SDK normalization (HTTP layer does SSE/JSON mapping).

### 2.2 `query(params)` → `queryLoop()` — `src/query.ts:219,1729 lines`

`QueryParams = {messages, systemPrompt, userContext, systemContext, canUseTool, toolUseContext, fallbackModel?, querySource, maxOutputTokensOverride?, maxTurns?, taskBudget?, deps?}`.

`deps: QueryDeps` (`query/deps.ts`) = `{callModel: queryModelWithStreaming, microcompact, autocompact, uuid}` — injectable for tests. Skye keeps this seam.

`queryLoop` state (`State`): `{messages, toolUseContext, autoCompactTracking, maxOutputTokensRecoveryCount, hasAttemptedReactiveCompact, maxOutputTokensOverride, pendingToolUseSummary, stopHookActive, turnCount, transition}`. `while(true)`:

1. **Prefetch (non-blocking):** `startRelevantMemoryPrefetch()` (once per turn, `using` dispose), `skillPrefetch.startSkillDiscoveryPrefetch()` (per iteration).
2. **Context shaping (in order):** `getMessagesAfterCompactBoundary()` → `applyToolResultBudget()` (per-message tool-result size cap, persists replacements) → snip-compact (`HISTORY_SNIP`) → `microcompact()` → context-collapse projection (`CONTEXT_COLLAPSE`) → `appendSystemContext(systemPrompt, systemContext)` → `autocompact()` (if fires: `buildPostCompactMessages()`, yield boundary, `messagesForQuery = postCompact`).
3. **Blocking-limit check:** `calculateTokenWarningState(tokenCountWithEstimation() - snipTokensFreed)`; if `isAtBlockingLimit` and no compaction/recovery owns it → yield `PROMPT_TOO_LONG`, return `{reason:'blocking_limit'}`.
4. **Model call:** `deps.callModel({messages: prependUserContext(messagesForQuery, userContext), systemPrompt: fullSystemPrompt, tools, signal, model, fallbackModel, querySource, agents, mcpTools, taskBudget, …})` — `services/api/claude.ts:752 queryModelWithStreaming` (3,419 lines: streaming, cache breakpoints, retry/fallback, usage accumulation, `addCacheBreakpoints`, `buildSystemPromptBlocks`).
5. **Stream consumption:** for each `message`: backfill `tool.backfillObservableInput()` on clone (never mutate API-bound input — prompt-cache byte stability); withhold recoverable errors (413 prompt-too-long, max-output-tokens, media-size) until recovery decision; `yield` unless withheld; if `assistant` with `tool_use` blocks → `toolUseBlocks.push()`, `needsFollowUp=true`, feed `StreamingToolExecutor.addTool()`; drain `getCompletedResults()`.
6. **Fallback:** `FallbackTriggeredError` + `fallbackModel` → tombstone orphaned messages, discard executor, strip thinking signatures, retry with new model.
7. **Abort:** if `abortController.signal.aborted` → drain executor (synthetic `tool_result` for in-flight tools) or `yieldMissingToolResultBlocks()`, yield interruption, return `{reason:'aborted_streaming'}`.
8. **No follow-up (`!needsFollowUp`):** recovery ladder — collapse-drain retry → reactive-compact retry → max-output-tokens escalation (8k→64k, ≤3 retries) → surface withheld error. Else `handleStopHooks()` (`query/stopHooks.ts:65`): stop hooks, memory extraction (`extractMemories`), session-memory, tool-use summary. Return terminal `{reason}`.
9. **Follow-up:** `runTools(toolUseBlocks, assistantMessages, canUseTool, toolUseContext)` (see §8) → append `toolResults` to `messages`, `turnCount++`, `state = {...}` (continue site), loop.

Terminal reasons: `blocking_limit | prompt_too_long | image_error | model_error | aborted_streaming | completed | max_turns | budget_exceeded | …` (`query/transitions.ts`).

### 2.3 Context construction (per API call)

`messagesForQuery` → `prependUserContext(messages, userContext)` (`utils/api.ts`) → `normalizeMessagesForAPI()` (tool-result pairing repair, thinking-block preservation, signature stripping) → `userMessageToMessageParam` / `assistantMessageToMessageParam` (`services/api/claude.ts:588,633`). Thinking blocks must be preserved for the whole trajectory (rules documented `query.ts:130-140`).

## 3. System prompt & context loading

- `utils/queryContext.ts:44 fetchSystemPromptParts()` — parallel: `getSystemPrompt(tools, model, addDirs, mcpClients)` + `getUserContext()` + `getSystemContext()`. If `customSystemPrompt` set, default + systemContext skipped.
- `constants/prompts.ts:444 getSystemPrompt()` (914 lines) — **static (cacheable)** sections: intro, system, doing-tasks, actions, using-tools, tone/style, output-efficiency → `SYSTEM_PROMPT_DYNAMIC_BOUNDARY` → **dynamic (registry-managed)** sections via `systemPromptSection(name, fn)`: session-guidance, memory (`loadMemoryPrompt()`), env-info, language, output-style, mcp-instructions, scratchpad, function-result-clearing, summarize-tool-results, token-budget, brief. `CLAUDE_CODE_SIMPLE` → 1-line prompt.
- `context.ts` — `getUserContext()` (memoized): `getClaudeMds(getMemoryFiles())` + `currentDate`. `getSystemContext()` (memoized): git status (branch, main branch, `status --short` ≤2k chars, last 5 commits, user) + cache-breaker injection. Skipped in remote mode.
- `utils/api.ts` — `prependUserContext` (userContext → first user message), `appendSystemContext` (systemContext → system prompt tail).
- `utils/attachments.ts` (2,600+ lines) — `getAttachmentMessages()` per turn: queued commands, hook results, plan-mode, todo reminders, relevant memories, MCP instruction deltas, deferred-tool deltas, agent-listing deltas, changed files, date-change. `startRelevantMemoryPrefetch()` runs Sonnet selection concurrently with streaming; consumed post-tools.
- `utils/systemPromptType.ts` — `SystemPrompt` branded type + `asSystemPrompt()`.

## 4. Skills, AGENTS.md / CLAUDE.md, developer/tool instructions

### 4.1 CLAUDE.md / AGENTS.md hierarchy — `utils/claudemd.ts` (1,479 lines)

`getMemoryFiles()` (memoized, async dir walk cwd→root):
1. **Managed:** `/etc/claude-code/CLAUDE.md` (all users).
2. **User:** `~/.claude/CLAUDE.md` (private global).
3. **Project:** `CLAUDE.md`, `.claude/CLAUDE.md`, `.claude/rules/*.md` per directory (checked in).
4. **Additional dirs** (`--add-dir`) if enabled.
5. `CLAUDE.local.md` (local, uncommitted).

`getClaudeMds(files)` concatenates with source headers. `filterInjectedMemoryFiles()` excludes auto-memory. `getMemoryFilesForNestedDirectory()` loads nested `CLAUDE.md` on demand (dedup via `loadedNestedMemoryPaths`). Excludes via `claudeMdExcludes` setting. **Skye:** rename to `AGENTS.md` (+ keep `CLAUDE.md` fallback), same walk, same memoization. No `AGENTS.md` support exists in source — new file, same loader.

### 4.2 Skills — `skills/loadSkillsDir.ts` (1,070 lines), `skills/bundledSkills.ts`, `tools/SkillTool/`

- Sources: `.claude/skills/*/SKILL.md` (project), `~/.claude/skills/` (user), plugin skills, bundled skills (`skills/bundled/*.ts` — 16 built-ins: `batch, claudeApi, debug, keybindings, loop, remember, simplify, skillify, stuck, updateConfig, verify, …`).
- `getSkillDirCommands()` (memoized) → `loadSkillsFromSkillsDir()` + `loadSkillsFromCommandsDir()` (legacy `.claude/commands/*.md`). Frontmatter parsed (`parseSkillFrontmatterFields`): `name, description, whenToUse, allowedTools, model, hooks, context, agent, argumentHint, disableModelInvocation, userInvocable`.
- `createSkillCommand()` → `Command {type:'prompt', getPromptForCommand}`. Dynamic discovery: `discoverSkillDirsForPaths()`, `addSkillDirectories()`, `activateConditionalSkillsForPaths()` (skill-search prefetch).
- `SkillTool` (`tools/SkillTool/SkillTool.ts:331`) — model-invoked; `prompt.ts:getPrompt()` lists skills within char budget (`formatCommandsWithinBudget`, 1% of context window). Execution = forked agent with skill prompt as system prompt (`utils/forkedAgent.ts:runForkedAgent`).
- `commands.ts:563 getSkillToolCommands`, `:586 getSlashCommandToolSkills` — memoized unions used by system prompt + `QueryEngine`.

### 4.3 Developer / tool instructions

- Tool descriptions: `Tool.prompt()` + `Tool.description()` per tool (see §8). Assembled into `getUsingYourToolsSection(enabledTools)` + per-tool blocks in `services/api/claude.ts:buildSystemPromptBlocks()`.
- Agent instructions: `AgentDefinition.prompt` (frontmatter `prompt:`) + `DEFAULT_AGENT_PROMPT` (`constants/prompts.ts:758`) + `enhanceSystemPromptWithEnvDetails()`.
- Output styles: `outputStyles/loadOutputStylesDir.ts` — `.claude/output-styles/*.md` → `OutputStyleConfig {name, description, prompt, keepCodingInstructions}` → `getOutputStyleSection()`. Plugin styles via `utils/plugins/loadPluginOutputStyles.ts`.
- Hooks as instructions: frontmatter `hooks:` parsed (`parseHooksFromFrontmatter`) → registered session-scoped (`utils/hooks/registerFrontmatterHooks.ts`).

## 5. Memory (short-term + long-term)

### 5.1 Short-term (in-context)

- `QueryEngine.mutableMessages` — full transcript for the conversation; `queryLoop` `state.messages` — per-turn working set. `getMessagesAfterCompactBoundary()` slices post-compaction.
- `FileStateCache` (`utils/fileStateCache.ts`) — LRU of read files (size-limited, `READ_FILE_STATE_CACHE_SIZE`); cloned per subagent (`cloneFileStateCache`).
- `toolResultStorage` (`utils/toolResultStorage.ts`) — `applyToolResultBudget()` replaces oversized tool results with file refs (`contentReplacementState`); `recordContentReplacement()` persists for resume.
- `history.ts` (464 lines) — **prompt history** (input recall, pasted-text refs `[Pasted text #N]`), not conversation memory. **Drop** for HTTP (frontend owns input history).

### 5.2 Long-term (disk)

- **Auto-memory (`memdir/`)** — `~/.claude/projects/<project>/memory/` (override via `CLAUDE_CODE_MEMORY_PATH_OVERRIDE` / `CLAUDE_COWORK_MEMORY_PATH_OVERRIDE`). Entrypoint `MEMORY.md` (≤200 lines / 25k bytes, `truncateEntrypointContent`). `buildMemoryPrompt()` → injected as `memory` system-prompt section + `loadMemoryPrompt()` for SDK custom-prompt path.
- **Recall:** `scanMemoryFiles()` (frontmatter headers) → `findRelevantMemories()` (`memdir/findRelevantMemories.ts:39`) — Sonnet `sideQuery` selects ≤5 files by manifest; `startRelevantMemoryPrefetch()` runs it concurrently with model streaming; `memoryFilesToAttachments()` + `filterDuplicateMemoryAttachments()` inject as attachments. Freshness via `memoryAge.ts` (`memoryFreshnessNote`).
- **Write:** `services/extractMemories/extractMemories.ts` — forked agent (`runForkedAgent`, cache-shared) at stop-hook time; `createAutoMemCanUseTool(memoryDir)` restricts to Read/Write/Edit/Glob/Grep/Bash in memory dir only. `initExtractMemories()` closure state; `drainPendingExtraction()` on session end.
- **Session memory:** `services/SessionMemory/sessionMemory.ts` — `shouldExtractMemory()`, `manuallyExtractSessionMemory()`, `createMemoryFileCanUseTool()`. `services/compact/sessionMemoryCompact.ts` — compaction via session-memory summary.
- **Team memory:** `memdir/teamMemPaths.ts` (`getTeamMemPath()`, `validateTeamMemWritePath()` — path-traversal guard), `teamMemPrompts.ts:buildCombinedMemoryPrompt()`, `services/teamMemorySync/` (secret scanner, watcher). **Drop** team sync for Skye v1; keep path validation.
- **Agent memory:** `tools/AgentTool/agentMemory.ts` (`loadAgentMemoryPrompt`, scope `user|project|local`), `agentMemorySnapshot.ts` (snapshot/restore across resume).
- **Memory types:** `memdir/memoryTypes.ts` — `MEMORY_TYPES`, frontmatter schema, `WHAT_NOT_TO_SAVE_SECTION`, `WHEN_TO_ACCESS_SECTION`, `TRUSTING_RECALL_SECTION`. `services/autoDream/` — background consolidation (`consolidationLock`, `consolidationPrompt`).

## 6. State management

| Layer | File | Role |
|---|---|---|
| Process-global | `bootstrap/state.ts` | Session id, cwd, project root, cost/usage/duration counters, model override, token budget, OTel meter, stats store. Singletons + `createSignal` pub/sub. **Skye:** per-session instance in `core/state/session.ts`. |
| App state | `state/AppStateStore.ts:89 AppState` (569 lines, `DeepImmutable`) + `state/store.ts:createStore()` (30 lines, `getState/setState/subscribe`) + `state/AppState.tsx` (React provider, `useAppState` selector hook) | `toolPermissionContext, mcp {clients, tools}, fileHistory, attribution, fastMode, effortValue, advisorModel, denialTracking, speculation, …`. **Skye:** keep `store.ts` + `AppState` type; drop `.tsx` provider (no React). |
| Turn state | `query.ts:State`, `query/config.ts:QueryConfig`, `query/deps.ts:QueryDeps` | Immutable params vs mutable cross-iteration state vs injectable I/O deps. **Keep verbatim.** |
| Tool context | `Tool.ts:158 ToolUseContext` | `options {commands, tools, mcpClients, agentDefinitions, …}`, `abortController`, `readFileState`, `getAppState/setAppState`, `messages`, `agentId/agentType`, `queryTracking {chainId, depth}`, `contentReplacementState`, `localDenialTracking`, UI callbacks (`setToolJSX`, `addNotification`, …). **Skye:** keep core fields; UI callbacks → event emitter. |
| Transcript | `utils/sessionStorage.ts` (1,500+ lines) | JSONL per session (`getTranscriptPath()`), `recordTranscript()` (chain via `parentUuid`, dedup via `messageSet`), `recordSidechainTranscript()` (subagents), `recordQueueOperation()`, `recordFileHistorySnapshot()`, `recordContentReplacement()`, `recordContextCollapseCommit()`. `cleanMessagesForLogging()` strips ephemeral progress. **Keep** as `core/state/transcript.ts`. |
| File history | `utils/fileHistory.ts` | Snapshots for rewind (`fileHistoryMakeSnapshot`). **Keep** (server-side rewind). |

## 7. MCP

- **Types:** `services/mcp/types.ts` — `McpServerConfig` union (stdio, SSE, SSE-IDE, WebSocket, HTTP, WebSocket-IDE, SDK, ClaudeAI-proxy), `MCPServerConnection = Connected | Failed | NeedsAuth | Pending | Disabled`, `SerializedTool/Client`, `MCPCliState`.
- **Config:** `services/mcp/config.ts` — scopes (local/project/user/enterprise), `getAllMcpConfigs()`, `addMcpConfig/removeMcpConfig`, `dedupPluginMcpServers/dedupClaudeAiMcpServers`, `filterMcpServersByPolicy()`, `isMcpServerDisabled()`. Files: `.mcp.json` (project), `~/.claude.json` (user).
- **Client:** `services/mcp/client.ts` (3,200+ lines) — `connectToServer()` (memoized, batch size `getMcpServerConnectionBatchSize()`), `fetchToolsForClient/fetchResourcesForClient/fetchCommandsForClient` (LRU-memoized), `getMcpToolsCommandsAndResources()`, `callMCPToolWithUrlElicitationRetry()` (elicitation `-32042`), `transformMCPResult/processMCPResult` (content → tool-result blocks), `setupSdkMcpClients()`, `reconnectMcpServerImpl()`. Transports: stdio, SSE, streamable-HTTP, WebSocket, in-process (`InProcessTransport.ts`), SDK (`SdkControlTransport.ts`).
- **Auth:** `services/mcp/auth.ts`, `oauthPort.ts`, `xaa.ts/xaaIdpLogin.ts` (cross-app access), `channelAllowlist/channelPermissions.ts`. **Skye:** keep stdio+HTTP+SSE; drop XAA/IDE transports.
- **Tool surface:** `tools/MCPTool/MCPTool.ts:27` — single generic tool wrapping all MCP tools (`inputSchema: z.object({}).passthrough()`); per-server tools materialized as `mcp__<server>__<tool>` in `assembleToolPool`. `ListMcpResourcesTool`, `ReadMcpResourceTool`, `McpAuthTool` (special, excluded from base pool). Instructions: `getMcpInstructionsSection(mcpClients)` → system prompt; delta variant via attachments.
- **Per-agent MCP:** `AgentDefinition.mcpServers: AgentMcpServerSpec[]` (name ref or inline config); `runAgent.ts:initializeAgentMcpServers()` connects additive servers, cleanup on agent end. Plugin-only policy gate (`isRestrictedToPluginOnly('mcp')`).

## 8. Tools & tool loop

### 8.1 `Tool` interface — `src/Tool.ts:362` (792 lines)

```ts
Tool<Input extends AnyObject, Output, P> = {
  name, aliases?, searchHint?, mcpInfo?, isMcp?, isLsp?,
  inputSchema: Input (zod), inputJSONSchema?, outputSchema?,
  call(args, context, canUseTool, parentMessage, onProgress?): Promise<ToolResult<Output>>,
  description(input, opts), prompt(opts),
  validateInput?(input, context): Promise<ValidationResult>,
  checkPermissions(input, context): Promise<PermissionResult>,
  preparePermissionMatcher?(input): Promise<(pattern)=>boolean>,
  isConcurrencySafe(input), isReadOnly(input), isDestructive?(input),
  isEnabled(), isOpenWorld?(input), requiresUserInteraction?(),
  interruptBehavior?(): 'cancel'|'block',
  shouldDefer?, alwaysLoad?, strict?,
  maxResultSizeChars, backfillObservableInput?(input),
  getPath?(input), userFacingName(input), getToolUseSummary?(input),
  getActivityDescription?(input), toAutoClassifierInput(input),
  mapToolResultToToolResultBlockParam(content, toolUseID),
  renderToolUseMessage / renderToolResultMessage / renderToolUseProgressMessage (React — drop),
  extractSearchText?(out), isSearchOrReadCommand?(input), isTransparentWrapper?(),
}
buildTool(def) // fills TOOL_DEFAULTS
```

`ToolUseContext` (§6), `ToolResult<T>`, `ToolPermissionContext {mode, additionalWorkingDirectories, alwaysAllow/Deny/AskRules, isBypassPermissionsModeAvailable, prePlanMode}`.

### 8.2 Registry — `src/tools.ts` (389 lines)

`getAllBaseTools()` — exhaustive list (~40 tools, env/feature-gated): `AgentTool, TaskOutputTool, BashTool, GlobTool, GrepTool, ExitPlanModeV2Tool, FileReadTool, FileEditTool, FileWriteTool, NotebookEditTool, WebFetchTool, TodoWriteTool, WebSearchTool, TaskStopTool, AskUserQuestionTool, SkillTool, EnterPlanModeTool, TaskCreate/Get/Update/ListTool, Enter/ExitWorktreeTool, SendMessageTool, TeamCreate/DeleteTool, REPLTool, SleepTool, cronTools, RemoteTriggerTool, MonitorTool, BriefTool, PowerShellTool, ListMcpResourcesTool, ReadMcpResourceTool, ToolSearchTool, …`. `getTools(permissionContext)` filters by `isEnabled()` + deny rules + `CLAUDE_CODE_SIMPLE` (Bash/Read/Edit only). `assembleToolPool(permissionContext, mcpTools)` — built-ins (sorted, cache-stable prefix) + MCP tools (sorted), `uniqBy(name)`. `filterToolsByDenyRules()` — blanket-deny strip before model sees tools.

### 8.3 Execution — `services/tools/`

- `toolOrchestration.ts:19 runTools()` (188 lines) — `partitionToolCalls()`: consecutive `isConcurrencySafe` tools batched concurrently (cap `CLAUDE_CODE_MAX_TOOL_USE_CONCURRENCY`, default 10, via `utils/generators.ts:all()`), others serial. Context modifiers applied after batch.
- `toolExecution.ts:337 runToolUse()` (1,745 lines) — per-tool pipeline: `findToolByName` (alias fallback via `getAllBaseTools`) → abort check → `checkPermissionsAndCallTool()`: `inputSchema.parse` → `validateInput()` → PreToolUse hooks (`executePreToolHooks`) → `canUseTool()` → `tool.call()` (progress callbacks) → PostToolUse hooks (`executePostToolHooks`) → `mapToolResultToToolResultBlockParam()` → `createUserMessage({content:[tool_result]})`. Errors → `classifyToolError()`, synthetic error `tool_result`. `buildSchemaNotSentHint()` for deferred tools.
- `StreamingToolExecutor.ts:40` (530 lines) — executes tools while model still streams; `addTool()`, `getCompletedResults()`, `getRemainingResults()`, `discard()` (on fallback/abort). Gated by Statsig `tengu_streaming_tool_execution2`.
- `toolHooks.ts` (650 lines) — hook bridging for tool execution.
- `ToolSearchTool` — deferred tools (`shouldDefer`) loaded on demand; `isToolSearchEnabledOptimistic()`.

### 8.4 Tool context building

`ToolUseContext.options.tools` = `assembleToolPool()` output. `toolUseContext.messages = messagesForQuery` set per iteration (`query.ts`). `readFileState` shared; `contentReplacementState` per-thread; `queryTracking` incremented per iteration (`chainId` stable per turn, `depth++`).

## 9. Agents (creation / management)

- **Definitions:** `tools/AgentTool/loadAgentsDir.ts` — `AgentDefinition = BuiltIn | Custom | Plugin`. Sources: built-ins (`builtInAgents.ts`: `general-purpose, explore, plan, statusline-setup, claude-code-guide, verification`), custom `.claude/agents/*.md` + JSON (`parseAgentFromMarkdown/Json`), plugin agents (`utils/plugins/loadPluginAgents.ts`). `getAgentDefinitionsWithOverrides()` (memoized). Fields: `agentType, whenToUse, tools?, disallowedTools?, skills?, mcpServers?, hooks?, model?, effort?, permissionMode?, maxTurns?, memory?, background?, isolation?`.
- **Creation:** `AgentTool.tsx` — model calls `AgentTool({description, prompt, subagent_type, …})`. `resolveAgentTools()` filters parent pool by `tools/disallowedTools`. `forkSubagent.ts` — fork mode (`FORK_AGENT`, `buildForkedMessages()`, cache-shared prompt).
- **Execution:** `runAgent.ts:248 runAgent()` (866+ lines) — recursive `query()` with: own `agentId` (`createAgentId()`), cloned `FileStateCache`, `createSubagentContext()` (no-op `setAppState`, `setAppStateForTasks` always-shared), agent MCP init/cleanup, `executeSubagentStartHooks()`, sidechain transcript (`recordSidechainTranscript`, `writeAgentMetadata`), `filterIncompleteToolCalls()`, `killShellTasksForAgent()` on exit. `resumeAgent.ts` — resume from sidechain.
- **Coordinator mode:** `coordinator/coordinatorMode.ts` — `isCoordinatorMode()`, `getCoordinatorSystemPrompt()`, `getCoordinatorUserContext()` (scratchpad dir). Workers via `AgentTool` + `SendMessageTool` + `TaskStopTool`.
- **Tasks (background):** `Task.ts` (125 lines) — `TaskType = local_bash | local_agent | remote_agent | in_process_teammate | local_workflow | monitor_mcp | dream`, `TaskStatus = pending|running|completed|failed|killed`, `generateTaskId()` (prefix + 8-char base36). `tasks/` — `LocalAgentTask, LocalShellTask (+killShellTasks), RemoteAgentTask, InProcessTeammateTask, DreamTask, LocalMainSessionTask, stopTask`. Tools: `TaskCreate/Get/List/Update/Output/StopTool`, `TodoWriteTool`. Output to disk (`utils/task/diskOutput.ts:getTaskOutputPath()`), polled via `TaskOutputTool`.

## 10. Message queue

- `utils/messageQueueManager.ts` (547 lines) — `QueuedCommand {value, mode, priority, uuid, isMeta?, bridgeOrigin?, …}`. `enqueue()` / `enqueuePendingNotification()` / `dequeue()` (priority-ordered via `getCommandsByMaxPriority()`) / `dequeueAll()` / `peek()` / `remove()` / `clearCommandQueue()`. `subscribeToCommandQueue` (signal). Aliases: `getPendingNotifications*` = same queue (notifications are queued commands).
- `query.ts` — `consumedCommandUuids: string[]` collected per turn; on normal return `notifyCommandLifecycle(uuid, 'completed')` (`utils/commandLifecycle.ts`). `getQueuedCommandAttachments()` injects queued user messages as attachments mid-turn.
- `history.ts` — separate prompt-history file (see §5.1). **Drop.**
- `context/QueuedMessageContext.tsx`, `hooks/useCommandQueue.ts` — React bindings. **Drop**; HTTP equivalent: `POST /sessions/:id/messages` enqueues, `GET /sessions/:id/stream` (SSE) dequeues.

## 11. Plugins & hooks

### 11.1 Plugins — `plugins/builtinPlugins.ts`, `utils/plugins/` (44 files)

- `registerBuiltinPlugin(def)` / `getBuiltinPlugins()` — `BuiltinPluginDefinition {name, description, version, skills?, hooks?, mcpServers?, defaultEnabled?, isAvailable?}`. ID format `{name}@builtin` vs `{name}@{marketplace}`. Enabled state: user setting > default > true.
- `pluginLoader.ts:3096 loadAllPlugins()` / `:3137 loadAllPluginsCacheOnly()` (memoized) — `createPluginFromPath()`, `loadPluginManifest()`, `mergePluginSources()`, `cachePlugin()` (npm/git/zip), `resolvePluginPath()`. Headless/SDK path uses **cache-only** (no network block); CCR seeds via `CLAUDE_CODE_SYNC_PLUGIN_INSTALL` / `CLAUDE_CODE_PLUGIN_SEED_DIR`.
- Plugin components: skills (`loadPluginCommands.ts`), agents (`loadPluginAgents.ts`), hooks (`loadPluginHooks.ts`), MCP servers (`mcpPluginIntegration.ts`), output styles (`loadPluginOutputStyles.ts`), LSP (`lspPluginIntegration.ts`). Marketplace: `marketplaceManager.ts`, `officialMarketplace*.ts`, `pluginBlocklist.ts`, `pluginPolicy.ts`.
- **Auth:** plugins have no auth of their own. Trust = `isSourceAdminTrusted(source)` + `isRestrictedToPluginOnly()` policy + `pluginBlocklist`. MCP servers inside plugins inherit MCP auth (§7). **Skye:** keep manifest + component loaders; drop marketplace auto-update/blocklist telemetry.

### 11.2 Hooks — `utils/hooks.ts` (4,300+ lines), `utils/hooks/` (17 files), `schemas/hooks.ts`

- Events (`types/hooks.ts:HookEvent`): `PreToolUse, PostToolUse, PostToolUseFailure, PermissionRequest, PermissionDenied, UserPromptSubmit, SessionStart, SessionEnd, Stop, SubagentStart, PreCompact, PostCompact, Notification, ConfigChange, CwdChanged, FileChanged, InstructionsLoaded, Setup, TeammateIdle, TaskCreated, TaskCompleted, …`.
- `execute*Hooks()` generators per event (`executePreToolHooks`, `executePostToolHooks`, `executeStopHooks`, …). Hook types (`schemas/hooks.ts:176 HookCommandSchema`): `command` (shell), `prompt` (LLM), `agent` (subagent), `http` (webhook, SSRF-guarded `ssrfGuard.ts`).
- Config: `hooksConfigManager.ts`, `hooksSettings.ts`, `hooksConfigSnapshot.ts`. Frontmatter hooks: `registerFrontmatterHooks.ts`, `registerSkillHooks.ts`. Async: `AsyncHookRegistry.ts`. Executors: `execAgentHook.ts`, `execHttpHook.ts`, `execPromptHook.ts`.
- `query/stopHooks.ts:65 handleStopHooks()` — stop-hook loop: run hooks → if blocking, inject message + continue loop (bounded by `stopHookActive`); triggers memory extraction + tool-use summary on final pass.

## 12. Analytics (how a new startup implements its own)

- `services/analytics/index.ts` — `logEvent(name, metadata)` / `logEventAsync()`. Metadata type-gated: `AnalyticsMetadata_I_VERIFIED_THIS_IS_NOT_CODE_OR_FILEPATHS = never` (compile-time PII guard). `attachAnalyticsSink(sink: AnalyticsSink)` — **the extension point**. `stripProtoFields()`.
- `services/analytics/sink.ts` — `initializeAnalyticsGates()`, sink killswitch (`sinkKillswitch.ts`). `config.ts` — `isAnalyticsDisabled()`. `datadog.ts`, `firstPartyEventLogger.ts`, `firstPartyEventLoggingExporter.ts` — transports.
- `services/analytics/growthbook.ts` (1,100+ lines) — feature flags: `getFeatureValue_CACHED_MAY_BE_STALE()`, `getFeatureValue_CACHED_WITH_REFRESH()`, `checkStatsigFeatureGate_*()`, `getDynamicConfig_*()`, `initializeGrowthBook()` (memoized), `setupPeriodicGrowthBookRefresh()`. `query/config.ts` snapshots gates once per `query()` call.
- `services/api/logging.ts` — `EMPTY_USAGE`, `NonNullableUsage`, `accumulateUsage/updateUsage` (also in `claude.ts:2924,2993`). `cost-tracker.ts` — `getTotalCost()`, `getModelUsage()`, `getTotalAPIDuration()`.
- **Skye implementation:** implement `AnalyticsSink {logEvent(name, metadata)}` → POST to own endpoint (or no-op). Replace GrowthBook with static config / env flags. Keep `logEvent` call sites (they are the instrumentation contract); drop `events_mono` protobuf types.

## 13. Security

| Layer | Mechanism | File |
|---|---|---|
| Permission modes | `default, acceptEdits, bypassPermissions, plan, auto, dontAsk` (`PermissionMode.ts`, `PERMISSION_MODES`) | `utils/permissions/` |
| Rule engine | `hasPermissionsToUseTool: CanUseToolFn` (`permissions.ts:473`) → `hasPermissionsToUseToolInner`: deny rules → ask rules → tool `checkPermissions()` → mode transforms (`dontAsk`→deny, `auto`→classifier). `checkRuleBasedPermissions()`, `applyPermissionRulesToPermissionContext()`, `syncPermissionRulesFromDisk()` | `utils/permissions/permissions.ts` (1,400+ lines) |
| Rules | `alwaysAllow/Deny/AskRules: ToolPermissionRulesBySource` (source: user/project/local/policy). `getDenyRuleForTool/getAskRuleForTool`, `permissionRuleParser.ts`, `shellRuleMatching.ts` (`Bash(git *)`), `shadowedRuleDetection.ts` | `types/permissions.ts`, `utils/permissions/PermissionRule.ts` |
| Classifier | Auto-mode LLM classifier (`yoloClassifier.ts`, `bashClassifier.ts`, `classifierDecision.ts`) + denial tracking (`denialTracking.ts`: consecutive-denial threshold → fallback to prompt) | `utils/permissions/` |
| Tool-level | Each tool's `checkPermissions()` (e.g. `BashTool/bashPermissions.ts`, `bashSecurity.ts`, `pathValidation.ts`, `readOnlyValidation.ts`, `sedValidation.ts`; `FileEditTool` path checks) | `tools/*/` |
| Sandbox | `utils/sandbox/`, `@anthropic-ai/sandbox-runtime`, `shouldUseSandbox.ts` | `tools/BashTool/` |
| Hooks gate | PreToolUse hooks can block/modify input; `shouldSkipHookDueToTrust()` | `utils/hooks.ts` |
| Secrets | `utils/secureStorage/` (macOS keychain, fallback, plaintext), `utils/auth.ts` (API key, OAuth tokens, AWS/GCP refresh), `services/oauth/` (code exchange, refresh, profile) | `utils/secureStorage/`, `services/oauth/` |
| SSRF / network | `utils/hooks/ssrfGuard.ts`, `utils/proxy.ts`, `utils/mtls.ts`, `upstreamproxy` NO_PROXY list | `utils/` |
| Path traversal | `memdir/teamMemPaths.ts:validateTeamMemWritePath()`, `utils/permissions/filesystem.ts` (scratchpad, allowed dirs) | `memdir/`, `utils/permissions/` |
| Prompt injection | `constants/cyberRiskInstruction.ts`, `CYBER_RISK_INSTRUCTION` in system prompt; `isClassifierDenial()`; `DENIAL_WORKAROUND_GUIDANCE` | `constants/`, `utils/messages.ts` |
| Audit | `permissionLogging.ts`, `logEvent('tengu_tool_use_*')`, transcript JSONL | `hooks/toolPermission/`, `services/analytics/` |

**Skye auth model (new):** HTTP API key / OAuth at `core/server/` edge → maps to `ToolPermissionContext.mode` per session. No interactive `ask` in headless: `ask` → `deny` (or queue for frontend approval via SSE `permission_request` event). Keep rule engine + `checkPermissions()` verbatim.

## 14. Directory-by-directory verdict (First Plan focus list)

| Source dir | Files | Verdict |
|---|---|---|
| `services/` | 130 | **Keep core:** `api/claude.ts, client.ts, errors.ts, withRetry.ts, logging.ts`, `compact/*`, `mcp/*` (minus XAA/IDE), `tools/*`, `analytics/index.ts` (interface only), `extractMemories/`, `SessionMemory/`, `toolUseSummary/`, `oauth/client.ts` (if OAuth kept). **Drop:** `analytics/datadog, firstParty*, growthbook` (→ static flags), `api/adminRequests, referral, overage*, ultrareview*, grove, sessionIngress, filesApi, bootstrap`, `lsp/*` (optional), `voice*`, `tips/`, `autoDream/` (v2), `MagicDocs/`, `PromptSuggestion/`, `AgentSummary/`, `awaySummary`, `claudeAiLimits*`, `diagnosticTracking`, `internalLogging`, `mockRateLimits`, `notifier`, `preventSleep`, `rateLimit*`, `remoteManagedSettings/`, `settingsSync/`, `policyLimits/` (→ own policy), `vcr.ts`. |
| `skills/` | 20 | **Keep:** `loadSkillsDir.ts`, `bundledSkills.ts`, `bundled/index.ts` + bundled skills (Anthropic skills, no-auth). **Drop:** `mcpSkillBuilders.ts` (→ MCP path). |
| `state/` | 6 | **Keep:** `AppStateStore.ts` (type), `store.ts`, `selectors.ts`, `onChangeAppState.ts`. **Drop:** `AppState.tsx` (React), `teammateViewHelpers.ts`. |
| `tasks/` | 12 | **Keep:** `types.ts`, `LocalAgentTask`, `LocalShellTask` (+`killShellTasks`), `stopTask.ts`. **Drop:** `RemoteAgentTask`, `InProcessTeammateTask`, `DreamTask`, `LocalMainSessionTask`, `pillLabel.ts`. |
| `tools/` | 184 (43 dirs) | **Keep:** `AgentTool` (minus `UI.tsx`), `BashTool`, `FileRead/Edit/WriteTool`, `GlobTool`, `GrepTool`, `WebFetchTool`, `WebSearchTool`, `TodoWriteTool`, `Task*Tool`, `SkillTool`, `AskUserQuestionTool`, `Enter/ExitPlanModeTool`, `MCPTool`, `List/ReadMcpResourceTool`, `ToolSearchTool`, `SyntheticOutputTool`, `SleepTool`, `NotebookEditTool`, `LSPTool` (optional), `shared/`, `utils.ts`. **Drop:** `UI.tsx` per tool (React), `BriefTool`, `ConfigTool`, `Enter/ExitWorktreeTool`, `PowerShellTool`, `REPLTool`, `RemoteTriggerTool`, `ScheduleCronTool`, `SendMessageTool`, `TeamCreate/DeleteTool`, `testing/`. |
| `upstreamproxy/` | 2 | **Drop** (CCR container MITM). Keep concept only if Skye runs in sandboxed containers: `relay.ts` CONNECT→WS pattern reusable. |
| `utils/` | 564 | **Keep ~120:** `messages.ts`, `api.ts`, `attachments.ts`, `queryContext.ts`, `queryHelpers.ts`, `processUserInput/` (minus `.tsx`), `permissions/` (all), `hooks.ts` + `hooks/`, `sessionStorage.ts`, `fileStateCache.ts`, `fileHistory.ts`, `toolResultStorage.ts`, `forkedAgent.ts`, `sideQuery.ts`, `model/`, `settings/` (minus mdm), `plugins/` (core loaders), `markdownConfigLoader.ts`, `frontmatterParser.ts`, `claudemd.ts`, `git.ts`, `cwd.ts`, `abortController.ts`, `generators.ts`, `tokens.ts`, `context.ts`, `thinking.ts`, `systemPromptType.ts`, `uuid.ts`, `errors.ts`, `log.ts`, `debug.ts`, `envUtils.ts`, `config.ts` (trimmed), `auth.ts` (trimmed), `secureStorage/` (optional), `shell/` (core), `bash/` (parser core), `task/diskOutput.ts`, `messageQueueManager.ts`, `commandLifecycle.ts`, `slashCommandParsing.ts`, `imageValidation/Resizer/Store.ts`, `toolResultStorage.ts`. **Drop ~440:** `computerUse/`, `swarm/`, `telemetry/`, `claudeInChrome/`, `deepLink/`, `teleport/`, `ultraplan/`, `nativeInstaller/`, `autoUpdater.ts`, `asciicast.ts`, `ansiToPng/Svg.ts`, `appleTerminalBackup.ts`, `background/remote/`, `chrome*`, `ide*`, `voice*`, `mcp/` (dup), `dxt/`, `github/`, `suggestions/`, `todo/` (dup), `memory/` (dup of memdir), `filePersistence/` (dup), `powershell/`, `git/` (keep core only), `sandbox/` (keep minimal), `plugins/` (marketplace/autoupdate/blocklist), `settings/mdm/`, `secureStorage/macOs*` (→ env/secret store). |
| `assistant/` | 1 | **Drop.** `sessionHistory.ts` is CCR remote-history client (axios + OAuth). Skye transcript is local (§6). |
| `bridge/` | 31 | **Drop.** Remote-control bridge (polling, JWT, trusted device, session runner). HTTP server replaces it. Keep `types.ts` concepts for SSE protocol if needed. |
| `bootstrap/` | 1 | **Keep** `state.ts` → `core/state/session.ts` (per-session). |
| `constants/` | 21 | **Keep:** `prompts.ts`, `systemPromptSections.ts`, `xml.ts`, `toolLimits.ts`, `apiLimits.ts`, `files.ts`, `messages.ts`, `outputStyles.ts`, `querySource.ts` (check), `betas.ts` (trim). **Drop:** `oauth.ts` (→ own auth), `product.ts`, `github-app.ts`, `figures.ts`, `keys.ts`, `spinnerVerbs.ts`, `turnCompletionVerbs.ts`, `cyberRiskInstruction.ts` (keep 1-line), `common.ts` (trim), `errorIds.ts` (trim), `system.ts` (trim). |
| `components/` | 389 | **Drop all.** React/Ink TUI. Frontend is new `frontend/` (React, HTTP client only). |
| `coordinator/` | 1 | **Keep** `coordinatorMode.ts` (multi-agent orchestration prompt/context). Drop worker-agent TUI glue. |
| `hooks/` | 104 | **Drop all** (React hooks). Keep `hooks/useCanUseTool.tsx` logic → `core/permissions/canUseTool.ts` (non-React). `hooks/toolPermission/handlers/*` → server permission handlers. |
| `entrypoints/` | 8 | **Keep:** `init.ts` (→ `bootstrap/init.ts`), `agentSdkTypes.ts` (→ `core/api/types.ts`, SDKMessage → SSE event types). **Drop:** `cli.tsx`, `mcp.ts`, `sandboxTypes.ts`, `sdk/*` (schemas → `core/schemas/`). |
| `memdir/` | 8 | **Keep all** (see §5.2). |
| `migrations/` | 11 | **Drop.** One-shot settings migrations (model alias renames). Skye has no legacy settings. |
| `plugins/` | 2 | **Keep:** `builtinPlugins.ts`, `bundled/index.ts` (`initBuiltinPlugins`). |
| `outputStyles/` | 1 | **Keep** `loadOutputStylesDir.ts`. |
| `query/` | 4 | **Keep all:** `config.ts`, `deps.ts`, `stopHooks.ts`, `tokenBudget.ts` (+ `transitions.ts` referenced). |
| `schemas/` | 1 | **Keep** `hooks.ts` → `core/schemas/hooks.ts`. Add `message.ts` (D1), `tool.ts`, `agent.ts`, `mcp.ts`. |
| `server/` | 3 | **Drop** `createDirectConnectSession.ts`, `directConnectManager.ts` (IDE DirectConnect). Keep `types.ts` (`ServerConfig`, `SessionState`) concepts → new `core/server/`. |

Top-level files: **Keep** `QueryEngine.ts`, `query.ts`, `Tool.ts`, `tools.ts`, `context.ts`, `Task.ts`, `tasks.ts`, `commands.ts` (type+registry only), `history.ts` (**drop**), `setup.ts` (**drop**), `main.tsx` (**drop**), `interactiveHelpers.tsx` (**drop**), `dialogLaunchers.tsx` (**drop**), `replLauncher.tsx` (**drop**), `ink.ts` (**drop**), `cost-tracker.ts` (**keep** → `core/state/cost.ts`), `costHook.ts` (**drop**).

## 15. File-to-file mapping (source → Skye, per `PLAN.md` structure)

`PLAN.md` target: `skye/{bootstrap,assistant,components,core/{context,services,schemas,memory,state,server,tools,plugins,skills,agent,tasks,coordinator,constants,utils,outputStyles,api},upstreamproxy,types,hooks,query,bridge,entrypoints,frontend,shared,docs,deployment}`. `assistant/`, `components/`, `upstreamproxy/`, `bridge/` in target are **not created** in Skye v1 (see §14 drops); `core/server/` + `core/api/` + `shared/` are **new**.

| Source | Skye destination | Change |
|---|---|---|
| `QueryEngine.ts` | `core/agent/engine.ts` | Keep class; `ask()` → SSE mapper in `core/server/` |
| `query.ts` | `core/agent/loop.ts` | Keep verbatim; `feature()` → config flags |
| `query/{config,deps,stopHooks,tokenBudget}.ts` | `core/agent/{config,deps,stopHooks,tokenBudget}.ts` | Keep verbatim |
| `Tool.ts` | `core/tools/tool.ts` | Keep; drop React render methods → `userFacingName` string only |
| `tools.ts` | `core/tools/registry.ts` | Keep `getAllBaseTools/getTools/assembleToolPool` |
| `tools/<Name>Tool/` | `core/tools/<name>.ts` | 1 file per tool (merge `prompt.ts`+`constants.ts`+tool); drop `UI.tsx` |
| `services/tools/{toolOrchestration,toolExecution,StreamingToolExecutor,toolHooks}.ts` | `core/tools/{orchestration,execution,streaming,hooks}.ts` | Keep verbatim |
| `services/api/claude.ts` | `core/api/model.ts` | Keep `queryModelWithStreaming`; drop `dumpPrompts`, `grove`, `sessionIngress` |
| `services/api/{client,errors,withRetry,logging,usage,errorUtils}.ts` | `core/api/{client,errors,retry,usage}.ts` | Keep; merge `logging+usage` |
| `services/compact/*` | `core/context/compact.ts` (+`microcompact.ts`) | Keep `autoCompact, compact, microCompact, prompt, grouping`; drop `sessionMemoryCompact`→memory, `apiMicrocompact`→merge |
| `services/mcp/*` | `core/tools/mcp/{types,config,client,auth}.ts` | Keep stdio/HTTP/SSE; drop XAA, IDE, `useManageMCPConnections.tsx`, `mcpServerApproval.tsx` |
| `services/analytics/index.ts` | `core/services/analytics.ts` | Interface + `attachAnalyticsSink` only |
| `services/analytics/growthbook.ts` | `core/constants/flags.ts` | Static flags; drop GrowthBook SDK |
| `services/extractMemories/*`, `SessionMemory/*` | `core/memory/{extract,session}.ts` | Keep |
| `memdir/*` | `core/memory/{memdir,paths,scan,relevant,types,age}.ts` | Keep; `teamMem*` → `core/memory/team.ts` (v2) |
| `utils/claudemd.ts` | `core/context/instructions.ts` | Keep; add `AGENTS.md` first |
| `context.ts` | `core/context/system.ts` | Keep `getUserContext/getSystemContext` |
| `constants/prompts.ts` | `core/context/prompt.ts` | Keep `getSystemPrompt`; trim ant-only sections |
| `utils/queryContext.ts` | `core/context/queryContext.ts` | Keep verbatim |
| `utils/attachments.ts` | `core/context/attachments.ts` | Keep; drop IDE/teammate attachments |
| `utils/messages.ts` + `utils/messages/{mappers,systemInit}.ts` | `core/schemas/message.ts` (D1) + `core/context/messages.ts` | Author missing types; keep factories |
| `utils/processUserInput/*` | `core/agent/input.ts` | Keep `processUserInput.ts`, `processTextPrompt.ts`; drop `.tsx` slash UI |
| `utils/messageQueueManager.ts` | `core/agent/queue.ts` | Keep; `QueuedCommand` → HTTP message DTO |
| `bootstrap/state.ts` | `core/state/session.ts` | Per-session instance |
| `state/{store,AppStateStore,selectors,onChangeAppState}.ts` | `core/state/store.ts` | Keep type+store; drop React |
| `utils/sessionStorage.ts` | `core/state/transcript.ts` | Keep `recordTranscript/recordSidechainTranscript` |
| `utils/fileStateCache.ts`, `fileHistory.ts`, `toolResultStorage.ts` | `core/state/{fileCache,fileHistory,toolResults}.ts` | Keep |
| `skills/loadSkillsDir.ts`, `bundledSkills.ts`, `bundled/*` | `core/skills/{loader,bundled}.ts` | Keep |
| `tools/SkillTool/` | `core/skills/skillTool.ts` | Keep minus `UI.tsx` |
| `tools/AgentTool/{loadAgentsDir,runAgent,forkSubagent,builtInAgents,agentToolUtils}.ts` + `built-in/*` | `core/agent/{agents,runner,fork,builtin}.ts` | Keep; drop `UI.tsx`, `agentDisplay.ts` |
| `Task.ts`, `tasks/{types,LocalAgentTask,LocalShellTask,stopTask}.ts` | `core/tasks/{task,localAgent,localShell}.ts` | Keep |
| `coordinator/coordinatorMode.ts` | `core/coordinator/mode.ts` | Keep |
| `utils/permissions/*` | `core/permissions/{engine,rules,classifier,filesystem}.ts` | Keep engine+rules; classifier optional |
| `hooks/useCanUseTool.tsx` | `core/permissions/canUseTool.ts` | De-Reactify |
| `utils/hooks.ts` + `utils/hooks/*` | `core/plugins/hooks.ts` | Keep executors; drop TUI progress |
| `schemas/hooks.ts` | `core/schemas/hooks.ts` | Keep |
| `plugins/builtinPlugins.ts`, `plugins/bundled/index.ts` | `core/plugins/builtin.ts` | Keep |
| `utils/plugins/{pluginLoader,loadPluginAgents,loadPluginCommands,loadPluginHooks,loadPluginOutputStyles,mcpPluginIntegration,schemas}.ts` | `core/plugins/{loader,agents,commands,hooks,outputStyles,mcp}.ts` | Keep core; drop marketplace/autoupdate |
| `outputStyles/loadOutputStylesDir.ts` | `core/outputStyles/loader.ts` | Keep |
| `entrypoints/init.ts` | `bootstrap/init.ts` | Keep minus TUI |
| `entrypoints/agentSdkTypes.ts` | `core/api/types.ts` | `SDKMessage` → SSE event union |
| `commands.ts` + `types/command.ts` | `core/agent/commands.ts` | Type + registry only |
| `utils/forkedAgent.ts`, `sideQuery.ts` | `core/agent/{fork,sideQuery}.ts` | Keep |
| `utils/model/*` | `core/api/models.ts` | Keep `model.ts`, `aliases.ts`, `agent.ts`; drop `modelStrings` gen |
| `utils/settings/*` | `core/services/settings.ts` | Keep `settings.ts`, `types.ts`, `constants.ts`; drop mdm |
| `utils/auth.ts`, `services/oauth/client.ts` | `core/services/auth.ts` | Keep API-key + OAuth refresh; drop keychain UI |
| `upstreamproxy/*` | — (not created) | Drop; document as container option |
| `bridge/*`, `assistant/*`, `server/*`, `components/*`, `ink/*`, `cli/*`, `screens/*`, `vim/*`, `keybindings/*`, `voice/*`, `buddy/*`, `remote/*`, `moreright/*`, `native-ts/*`, `migrations/*` | — (not created) | Drop |
| *(new)* HTTP server | `core/server/{server,routes,sse,auth}.ts` + `entrypoints/server.ts` | New: Express/Fastify or `node:http`; `POST /sessions`, `POST /sessions/:id/messages`, `GET /sessions/:id/stream` (SSE), `GET /sessions/:id/transcript` |
| *(new)* Shared DTOs | `shared/{types,events}.ts` | `Message`, `ToolCall`, `PermissionRequest`, `SessionEvent` — frontend never imports `core/` |
| *(new)* Frontend | `frontend/` (React+Vite) | New; consumes `shared/` only |

## 16. Minimal dependency set (Skye)

Keep: `@anthropic-ai/sdk`, `@modelcontextprotocol/sdk`, `zod`, `lodash-es` (memoize/uniqBy — or replace with 20-line utils), `strip-ansi` (server logs only). Drop: `ink`, `react` (core), `commander`, `chalk`, `axios` (→ `fetch`), `@opentelemetry/*` (→ own sink), `@growthbook/growthbook`, `chokidar` (→ `fs.watch`), `execa` (→ `node:child_process`), `fuse.js`, `highlight.js`, `diff`, `ignore` (keep — gitignore semantics for file tools), `env-paths`, `figures`, `cli-boxes`, `bidi-js`, `@alcalzone/ansi-tokenize`, `@ant/*`, `@aws-sdk/client-bedrock-runtime` (optional provider), `google-auth-library` (optional). Runtime: Node 18+ (no Bun).

## 17. What to build first (feeds `docs/ROADMAP.md`)

1. `core/schemas/message.ts` (D1) + `core/tools/tool.ts` + `core/tools/registry.ts` + 6 file tools + `core/agent/{engine,loop}.ts` + `core/api/model.ts` + `core/server/` SSE. → Headless loop, no skills/MCP/plugins.
2. `core/context/*` + `core/memory/*` + `core/skills/*` + `core/permissions/*` + `core/plugins/hooks.ts`. → Full prompt, memory, skills, security.
3. `core/tools/mcp/*` + `core/agent/agents.ts` + `core/tasks/*` + `core/plugins/loader.ts` + `core/coordinator/*`. → Subagents, MCP, plugins.
4. `frontend/` + `shared/` + `deployment/` + analytics sink. → HTTP product.

## 18. Addenda (completeness pass — queue drain, task events, prompt caching, budget continuation)

- **Queue drain (`utils/queueProcessor.ts`)** — between turns `processQueueIfReady()` drains `messageQueueManager`: slash commands (`/…`) execute one-at-a-time via `executeInput` (preserve per-command error isolation); non-slash items batch by mode (prompt vs task-notification never mixed); subagent-addressed items are skipped so they don't stall the main queue. Caller re-invokes after each turn until empty.
- **Task events (`utils/sdkEventQueue.ts`)** — `system` events `task_started` / `task_progress` (usage, tool_uses, duration_ms, workflow_progress deltas) / `task_notification` (completed|failed|stopped + output_file + summary) are queued and drained directly into the output stream — they do NOT parse through the XML notification path and do NOT trigger the LLM loop. VS Code/consumers use them to update subagent panels.
- **Prompt caching (`services/api/claude.ts`)** — `cache_control: ephemeral` markers: exactly one message-level marker per request (last message carrying it); tools carry cache_control via toolSchemas; system/prompt changes that bust cache cost ~20K tokens per flip, so chrome (`getCacheControl({querySource})`) is kept stable mid-session.
- **Budget continuation (`query/tokenBudget.ts` + `utils/tokenBudget.ts`)** — `createBudgetTracker()`; when turn tokens hit `COMPLETION_THRESHOLD` (0.9 × budget) a nudge message continues the turn until budget exhaustion or diminishing returns (`DIMINISHING_THRESHOLD` = 500 delta tokens), then emits a completion event.
