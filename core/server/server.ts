// Skye HTTP server — node:http + SSE. Frontend uses shared/ DTOs only.
import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { QueryEngine } from "../agent/engine.js";
import { assembleToolPool } from "../tools/registry.js";
import type { PermissionResult } from "../tools/tool.js";

function sendJson(res: ServerResponse, status: number, body: unknown) { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); }
function readBody(req: IncomingMessage): Promise<string> { return new Promise((resolve) => { let d = ""; req.on("data", (c) => (d += c)); req.on("end", () => resolve(d)); }); }
export function createSkyeServer(opts: { apiKey?: string; model?: string; port?: number } = {}) {
  const sessions = new Map<string, QueryEngine>();
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (req.method === "GET" && url.pathname === "/health") return sendJson(res, 200, { ok: true, agent: "Skye", team: "Cactus AI" });
    if (req.method === "POST" && url.pathname === "/sessions") {
      const id = randomUUID();
      sessions.set(id, new QueryEngine({ cwd: process.cwd(), tools: assembleToolPool(), model: opts.model ?? process.env.SKYE_MODEL ?? "claude-sonnet-4-5", apiKey: opts.apiKey, canUseTool: async (): Promise<PermissionResult> => ({ behavior: "allow" }) }));
      return sendJson(res, 201, { id });
    }
    const m = url.pathname.match(/^\/sessions\/([^/]+)\/messages$/);
    if (req.method === "POST" && m) {
      const engine = sessions.get(m[1]!);
      if (!engine) return sendJson(res, 404, { error: "session not found" });
      const body = JSON.parse(await readBody(req) || "{}") as { prompt?: string };
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      for await (const event of engine.submitMessage(body.prompt ?? "")) { res.write(`data: ${JSON.stringify(event)}\n\n`); }
      res.end();
      return;
    }
    return sendJson(res, 404, { error: "not found" });
  });
  return { server, sessions, listen: (port = opts.port ?? Number(process.env.PORT ?? 8787)) => new Promise<void>((resolve) => server.listen(port, "0.0.0.0", resolve)) };
}
