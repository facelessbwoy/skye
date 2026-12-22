// Skye QueryEngine — session lifecycle: settings → hooks → prompt → transcript → query.
import { randomUUID } from "node:crypto";
import type { Message, StreamEvent } from "../schemas/message.js";
import type { CanUseToolFn, Tools } from "../tools/tool.js";
import type { ToolUseContext } from "./context.js";
import { getFullSystemPrompt } from "../context/prompt.js";
import { recordTranscript } from "../state/transcript.js";
import { getMemoryBaseDir } from "../memory/paths.js";
import { getAttachmentMessages } from "../context/attachments.js";
import { getSettings } from "../services/settings.js";
import { getPluginHooks } from "../plugins/loader.js";
import { executeHooks } from "../plugins/hooks.js";
import { createStore, getDefaultAppState, type AppState, type Store } from "../state/store.js";
import { logEvent } from "../services/analytics.js";
import { query, type Terminal } from "./loop.js";
import { resolveModelProvider } from "../api/provider/registry.js";

export type EngineConfig = { cwd: string; tools: Tools; canUseTool: CanUseToolFn; maxTurns?: number; sessionId?: string };
export type EngineEvent = Message | StreamEvent | Terminal;

export class QueryEngine {
  readonly sessionId: string;
  private messages: Message[] = [];
  private abortController = new AbortController();
  private store: Store<AppState>;
  constructor(private config: EngineConfig) {
    this.sessionId = config.sessionId ?? randomUUID();
    this.store = createStore(getDefaultAppState(config.cwd, ""));
  }
  getState(): AppState { return this.store.getState(); }
  abort(): void { this.abortController.abort(); }

  async *submitMessage(prompt: string): AsyncGenerator<EngineEvent, Terminal> {
    const settings = await getSettings(this.config.cwd);
    let resolved: ReturnType<typeof resolveModelProvider>;
    try {
      resolved = resolveModelProvider(settings);
    } catch (e) {
      yield { type: "error", error: (e as Error).message } as StreamEvent;
      return { reason: "not_configured" };
    }
    this.store.setState((s) => ({
      ...s,
      model: resolved.model,
      toolPermissionContext: {
        ...s.toolPermissionContext,
        mode: settings.permissionMode ?? s.toolPermissionContext.mode,
        alwaysAllowRules: settings.allowRules ?? [],
        alwaysDenyRules: settings.denyRules ?? [],
        alwaysAskRules: settings.askRules ?? [],
      },
    }));
    const hooks = { ...getPluginHooks(), ...(settings.hooks ?? {}) };

    // UserPromptSubmit hooks may veto the prompt before it reaches the model.
    const promptHookResults = await executeHooks(hooks, "UserPromptSubmit", { prompt });
    const blocked = promptHookResults.find((r) => r.blockingError);
    if (blocked) { yield { type: "prompt_blocked", error: blocked.blockingError } as StreamEvent; return { reason: "prompt_blocked" }; }

    this.messages.push({ type: "user", uuid: randomUUID(), timestamp: new Date().toISOString(), message: { role: "user", content: prompt } } as Message);
    const systemPrompt = await getFullSystemPrompt(this.config.tools as unknown as { name: string }[], this.store.getState().model, this.config.cwd);
    this.messages.push(...await getAttachmentMessages({ memoryDir: getMemoryBaseDir(this.config.cwd), queued: [], hookResults: [] }));
    await recordTranscript(this.sessionId, this.messages);
    logEvent("session_submit", { tools: this.config.tools.length });

    const state = this.store.getState();
    const ctx: ToolUseContext = {
      options: { commands: [], mainLoopModel: state.model, tools: this.config.tools, thinkingConfig: { type: "disabled" }, mcpClients: [], isNonInteractiveSession: true, agentDefinitions: { activeAgents: [], allAgents: [] } },
      abortController: this.abortController,
      readFileState: new Map(),
      getAppState: () => this.store.getState(),
      setAppState: (f) => this.store.setState((prev) => ({ ...prev, ...f({ toolPermissionContext: prev.toolPermissionContext }) })),
      messages: this.messages,
      setInProgressToolUseIDs: () => {},
      setResponseLength: () => {},
      updateFileHistoryState: () => {},
      updateAttributionState: () => {},
    };
    const terminal = yield* query({
      messages: this.messages,
      systemPrompt,
      canUseTool: this.config.canUseTool,
      toolUseContext: ctx,
      model: state.model,
      maxTurns: this.config.maxTurns,
      provider: resolved.provider,
      providerConfig: resolved.config,
      hooks,
      tokenBudget: settings.tokenBudget,
      onUsage: (u) => this.store.setState((s) => ({ ...s, totalInputTokens: s.totalInputTokens + u.inputTokens, totalOutputTokens: s.totalOutputTokens + u.outputTokens })),
    });
    await recordTranscript(this.sessionId, this.messages);
    logEvent("session_complete", { turns: this.messages.length });
    return terminal;
  }
}
