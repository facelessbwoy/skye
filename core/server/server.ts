// Skye HTTP server — node:http + SSE with real interactive permission approval.
// Frontend consumes shared/ DTOs only; approval flows through POST /sessions/:id/permissions/:toolUseId.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { QueryEngine, type EngineEvent } from "../agent/engine.js";
import { assembleToolPool } from "../tools/registry.js";
import { materializeMcpTools } from "../tools/mcpTool.js";
import { loadMcpServers, type McpServerConfig } from "../tools/mcp.js";
import { hasPermissionsToUseTool } from "../permissions/engine.js";
import { executeHooks } from "../plugins/hooks.js";
import { toSharedEvent } from "../api/types.js";
import { PROVIDERS, resolveModelProvider, resolveProviderById, resolveActiveProviderId } from "../api/provider/registry.js";
import { getSettings, updateSettings } from "../services/settings.js";
import { getEmptyToolPermissionContext, type PermissionResult, type ToolUseContext } from "../tools/tool.js";
import { getDefaultAppState, type AppState } from "../state/AppStateStore.js";
import { createFileStateCacheWithSizeLimit, READ_FILE_STATE_CACHE_SIZE } from "../utils/fileStateCache.js";
import type { MCPServerConnection } from "../services/mcp/types.js";
import { logEvent } from "../services/analytics.js";

type PendingPermission = { resolve: (r: PermissionResult) => void; timer: NodeJS.Timeout };
type SessionRecord = { engine: QueryEngine; activeRes: ServerResponse | null; pending: Map<string, PendingPermission>; queue: Promise<void> };
const PERMISSION_TIMEOUT_MS = 120_000;

function sendJson(res: ServerResponse, status: number, body: unknown): void { res.writeHead(status, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS", "access-control-allow-headers": "content-type" }); res.end(JSON.stringify(body)); }
function readBody(req: IncomingMessage): Promise<string> { return new Promise((resolve) => { let d = ""; req.on("data", (c) => (d += c)); req.on("end", () => resolve(d)); }); }

export type SkyeServerOptions = { port?: number; mcpServers?: McpServerConfig[] };

export function createSkyeServer(opts: SkyeServerOptions = {}) {
  const sessions = new Map<string, SessionRecord>();

  const canUseTool = async (tool: Parameters<typeof hasPermissionsToUseTool>[0], input: Record<string, unknown>, context: Parameters<typeof hasPermissionsToUseTool>[2], assistant: Parameters<typeof hasPermissionsToUseTool>[3], toolUseId: string): Promise<PermissionResult> => {
    const result = await hasPermissionsToUseTool(tool, input, context, assistant, toolUseId);
    if (result.behavior !== "ask") return result;
    // Find the session that owns this context via its active stream.
    for (const record of sessions.values()) {
      if (!record.activeRes || record.activeRes.writableEnded) continue;
      record.activeRes.write(`data: ${JSON.stringify({ type: "permission_request", toolUseId, toolName: tool.name, input })}\n\n`);
      return new Promise<PermissionResult>((resolve) => {
        const timer = setTimeout(() => { record.pending.delete(toolUseId); resolve({ behavior: "deny", message: "Permission request timed out" }); }, PERMISSION_TIMEOUT_MS);
        record.pending.set(toolUseId, { resolve, timer });
      });
    }
    return { behavior: "deny", message: `No interactive client connected to approve '${tool.name}' — pre-authorize via .skye/settings.json allowRules` };
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    try {
      if (req.method === "OPTIONS") { res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS", "access-control-allow-headers": "content-type" }); return res.end(); }
      if (req.method === "GET" && url.pathname === "/health") return sendJson(res, 200, { ok: true, agent: "Skye", team: "Cactus AI" });

      if (req.method === "GET" && url.pathname === "/settings") return sendJson(res, 200, { settings: await getSettings(process.cwd()) });
      if (req.method === "PUT" && url.pathname === "/settings") {
        const patch = JSON.parse((await readBody(req)) || "{}") as Record<string, unknown>;
        await updateSettings(process.cwd(), patch);
        return sendJson(res, 200, { settings: await getSettings(process.cwd()) });
      }

      if (req.method === "GET" && url.pathname === "/providers") {
        const settings = await getSettings(process.cwd());
        const active = resolveActiveProviderId(settings);
        return sendJson(res, 200, { providers: PROVIDERS.map((p) => ({ id: p.id, displayName: p.displayName, active: active === p.id, configured: !p.apiKeyEnv || !!process.env[p.apiKeyEnv] })) });
      }
      if (req.method === "GET" && url.pathname === "/models") {
        const settings = await getSettings(process.cwd());
        try {
          const requested = url.searchParams.get("provider");
          const { provider, config } = requested
            ? resolveProviderById(requested, settings)
            : (() => { const r = resolveModelProvider(settings); return { provider: r.provider, config: r.config }; })();
          const models = await provider.listModels(config);
          return sendJson(res, 200, { models });
        } catch (e) {
          return sendJson(res, 400, { error: (e as Error).message });
        }
      }

      if (req.method === "GET" && url.pathname === "/sessions") return sendJson(res, 200, { sessions: [...sessions.keys()] });

      if (req.method === "POST" && url.pathname === "/sessions") {
        try {
          resolveModelProvider(await getSettings(process.cwd()));
        } catch (e) {
          return sendJson(res, 400, { error: (e as Error).message });
        }
        const mcpClients = await loadMcpServers(opts.mcpServers ?? []);
        const tools = [...assembleToolPool(getEmptyToolPermissionContext(), []), ...materializeMcpTools(mcpClients)];
        const id = crypto.randomUUID();
        // Per-session app state: engine reads/writes permission context, tasks, etc.
        let appState: AppState = getDefaultAppState();
        const getAppState = () => appState;
        const setAppState = (f: (prev: AppState) => AppState) => { appState = f(appState); };
        const engine = new QueryEngine({
          cwd: process.cwd(),
          tools,
          commands: [],
          // loadMcpServers (tools/mcp.ts) yields lightweight {name, client} handles;
          // engine consumers filter on type === 'connected' and tools are already
          // materialized above, so a structural cast is safe here.
          mcpClients: mcpClients as unknown as MCPServerConnection[],
          agents: [],
          canUseTool,
          getAppState,
          setAppState,
          sessionId: id,
          readFileCache: createFileStateCacheWithSizeLimit(READ_FILE_STATE_CACHE_SIZE),
        });
        sessions.set(id, { engine, activeRes: null, pending: new Map(), queue: Promise.resolve() });
        logEvent("session_created", { mcpServers: mcpClients.length });
        // SessionStart hooks: failures logged, never block session creation.
        try {
          const { getSettings } = await import("../services/settings.js");
          const { getPluginHooks } = await import("../plugins/loader.js");
          const settings = await getSettings(process.cwd());
          await executeHooks({ ...getPluginHooks(), ...(settings.hooks ?? {}) }, "SessionStart", { sessionId: id, cwd: process.cwd() });
        } catch (e) { logEvent("session_start_hook_error", { error: String(e) }); }
        return sendJson(res, 201, { id });
      }

      const msgMatch = url.pathname.match(/^\/sessions\/([^/]+)\/messages$/);
      if (req.method === "POST" && msgMatch) {
        const record = sessions.get(msgMatch[1]!);
        if (!record) return sendJson(res, 404, { error: "session not found" });
        const body = JSON.parse((await readBody(req)) || "{}") as { prompt?: string };
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive", "x-accel-buffering": "no", "access-control-allow-origin": "*" });
        res.write(": skye stream\n\n");
        // Per-session queue: overlapping message POSTs serialize (source: message queue semantics).
        const onClose = () => { for (const [, p] of record.pending) { clearTimeout(p.timer); p.resolve({ behavior: "deny", message: "Client disconnected" }); } record.pending.clear(); };
        req.on("close", onClose);
        const turn = async () => {
          record.activeRes = res;
          try {
            const it = record.engine.submitMessage(body.prompt ?? "");
            for (;;) {
              const r = await it.next();
              if (r.done) {
                const terminal = r.value as { reason?: string } | undefined;
                if (terminal?.reason && !res.writableEnded) res.write(`data: ${JSON.stringify({ type: "terminal", reason: terminal.reason })}\n\n`);
                break;
              }
              if (res.writableEnded) { await it.return(undefined as never); break; }
              for (const ev of toSharedEvent(r.value)) {
                res.write(`data: ${JSON.stringify(ev)}\n\n`);
              }
            }
          } catch (e) {
            if (!res.writableEnded) {
              res.write(`data: ${JSON.stringify({ type: "error", error: String(e) })}\n\n`);
              res.write(`data: ${JSON.stringify({ type: "terminal", reason: "engine_error" })}\n\n`);
            }
          } finally {
            record.activeRes = null;
            if (!res.writableEnded) res.end();
          }
        };
        record.queue = record.queue.then(turn, turn);
        await record.queue;
        return;
      }

      const permMatch = url.pathname.match(/^\/sessions\/([^/]+)\/permissions\/([^/]+)$/);
      if (req.method === "POST" && permMatch) {
        const record = sessions.get(permMatch[1]!);
        if (!record) return sendJson(res, 404, { error: "session not found" });
        const pending = record.pending.get(permMatch[2]!);
        if (!pending) return sendJson(res, 409, { error: "no pending permission request" });
        const body = JSON.parse((await readBody(req)) || "{}") as { behavior?: "allow" | "deny"; message?: string };
        record.pending.delete(permMatch[2]!);
        clearTimeout(pending.timer);
        pending.resolve({ behavior: body.behavior === "allow" ? "allow" : "deny", message: body.message });
        return sendJson(res, 200, { resolved: true });
      }

      if (req.method === "GET" && url.pathname.endsWith("/transcript")) {
        const id = url.pathname.split("/")[2];
        const record = id ? sessions.get(id) : undefined;
        if (!record) return sendJson(res, 404, { error: "session not found" });
        const { readTranscript } = await import("../state/transcript.js");
        return sendJson(res, 200, { messages: await readTranscript(id!) });
      }

      if (req.method === "DELETE" && url.pathname.startsWith("/sessions/")) {
        const id = url.pathname.split("/")[2];
        const record = id ? sessions.get(id) : undefined;
        if (!record) return sendJson(res, 404, { error: "session not found" });
        record.engine.abort();
        sessions.delete(id!);
        // SessionEnd hooks: failures logged, never block deletion.
        try {
          const { getSettings } = await import("../services/settings.js");
          const { getPluginHooks } = await import("../plugins/loader.js");
          const settings = await getSettings(process.cwd());
          await executeHooks({ ...getPluginHooks(), ...(settings.hooks ?? {}) }, "SessionEnd", { sessionId: id } as any);
        } catch (e) { logEvent("session_end_hook_error", { error: String(e) }); }
        return sendJson(res, 200, { deleted: true });
      }

      return sendJson(res, 404, { error: "not found" });
    } catch (e) {
      if (!res.headersSent) sendJson(res, 500, { error: String(e) });
      else res.end();
    }
  });
  return { server, sessions, canUseTool, listen: (port = opts.port ?? Number(process.env.PORT ?? 8787)) => new Promise<void>((resolve) => server.listen(port, "0.0.0.0", resolve)) };
}
export type { EngineEvent };
