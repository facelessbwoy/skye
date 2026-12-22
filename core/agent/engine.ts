// Skye QueryEngine — session lifecycle (simplified submitMessage).
import { randomUUID } from "node:crypto";
import type { Message } from "../schemas/message.js";
import type { CanUseToolFn, Tools } from "../tools/tool.js";
import type { ToolUseContext } from "./context.js";
import { getFullSystemPrompt } from "../context/prompt.js";
import { recordTranscript } from "../state/transcript.js";
import { getMemoryBaseDir } from "../memory/paths.js";
import { getAttachmentMessages } from "../context/attachments.js";
import { logEvent } from "../services/analytics.js";
import { query } from "./loop.js";
import { createClient } from "../api/model.js";

export type EngineConfig = { cwd: string; tools: Tools; model: string; canUseTool: CanUseToolFn; apiKey?: string; maxTurns?: number; sessionId?: string };
export class QueryEngine {
  readonly sessionId: string;
  private messages: Message[] = [];
  private abortController = new AbortController();
  constructor(private config: EngineConfig) { this.sessionId = config.sessionId ?? randomUUID(); }
  async *submitMessage(prompt: string): AsyncGenerator<Message | { reason: string }> {
    this.messages.push({ type: "user", uuid: randomUUID(), timestamp: new Date().toISOString(), message: { role: "user", content: prompt } } as Message);
    const defaultSystemPrompt = await getFullSystemPrompt(this.config.tools as unknown as { name: string }[], this.config.model, this.config.cwd);
    this.messages.push(...await getAttachmentMessages({ memoryDir: getMemoryBaseDir(this.config.cwd), queued: [], hookResults: [] }));
    await recordTranscript(this.sessionId, this.messages);
    logEvent("session_submit", { tools: this.config.tools.length });
    const ctx: ToolUseContext = { options: { commands: [], mainLoopModel: this.config.model, tools: this.config.tools, thinkingConfig: { type: "disabled" }, mcpClients: [], isNonInteractiveSession: true, agentDefinitions: { activeAgents: [], allAgents: [] } }, abortController: this.abortController, readFileState: new Map(), getAppState: () => ({ toolPermissionContext: { mode: "default", additionalWorkingDirectories: new Map(), alwaysAllowRules: {}, alwaysDenyRules: {}, alwaysAskRules: {}, isBypassPermissionsModeAvailable: false } }), setAppState: () => {}, messages: this.messages, setInProgressToolUseIDs: () => {}, setResponseLength: () => {}, updateFileHistoryState: () => {}, updateAttributionState: () => {} };
    const client = createClient(this.config.apiKey);
    yield* query({ messages: this.messages, systemPrompt: defaultSystemPrompt, userContext: {}, canUseTool: this.config.canUseTool, toolUseContext: ctx, model: this.config.model, maxTurns: this.config.maxTurns, client });
    await recordTranscript(this.sessionId, this.messages);
  }
}
