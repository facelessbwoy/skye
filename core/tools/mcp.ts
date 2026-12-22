// Skye MCP client — stdio + HTTP/SSE transports with real session handling (MCP 2025-06-18).
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";

export type McpTransport = "stdio" | "http" | "sse";
export type McpServerConfig = { name: string; transport: McpTransport; command?: string; args?: string[]; url?: string; headers?: Record<string, string>; env?: Record<string, string> };
export type McpToolDescriptor = { name: string; description: string; inputSchema: unknown };
type RpcMessage = { jsonrpc: "2.0"; id?: number; method?: string; params?: unknown; result?: unknown; error?: { code: number; message: string } };

export class McpClient {
  private tools: McpToolDescriptor[] = [];
  private seq = 0;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private child: ChildProcessWithoutNullStreams | null = null;
  private sessionId: string | null = null;
  private stdioBuf = "";
  constructor(private config: McpServerConfig) {}

  async connect(): Promise<void> {
    if (this.config.transport === "stdio") await this.connectStdio();
    else await this.connectHttp();
    await this.notify("notifications/initialized", {});
    const tools = (await this.rpc("tools/list", {})) as { tools?: McpToolDescriptor[] };
    this.tools = tools.tools ?? [];
  }

  private async connectStdio(): Promise<void> {
    const child = spawn(this.config.command!, [...(this.config.args ?? [])], { env: { ...process.env, ...this.config.env }, stdio: ["pipe", "pipe", "pipe"] });
    this.child = child;
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => this.onStdioData(chunk));
    child.on("error", (e) => this.failAll(e));
    child.on("close", (code) => this.failAll(new Error(`MCP stdio closed (code ${code})`)));
    const init = (await this.rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "skye", version: "0.1.0" } })) as { protocolVersion?: string };
    if (!init) throw new Error("MCP initialize failed");
  }

  private onStdioData(chunk: string): void {
    this.stdioBuf += chunk;
    let idx: number;
    while ((idx = this.stdioBuf.indexOf("\n")) >= 0) {
      const line = this.stdioBuf.slice(0, idx).trim();
      this.stdioBuf = this.stdioBuf.slice(idx + 1);
      if (!line) continue;
      let msg: RpcMessage;
      try { msg = JSON.parse(line) as RpcMessage; } catch { continue; }
      this.settle(msg);
    }
  }

  private settle(msg: RpcMessage): void {
    if (msg.id == null) return;
    const entry = this.pending.get(msg.id);
    if (!entry) return;
    this.pending.delete(msg.id);
    if (msg.error) entry.reject(new Error(`MCP error ${msg.error.code}: ${msg.error.message}`));
    else entry.resolve(msg.result);
  }

  private async connectHttp(): Promise<void> {
    const url = this.config.url!;
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...this.config.headers },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++this.seq, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "skye", version: "0.1.0" } } }),
    });
    if (!res.ok) throw new Error(`MCP initialize HTTP ${res.status}: ${await res.text()}`);
    this.sessionId = res.headers.get("mcp-session-id");
    // Consume initialize result (JSON or SSE framed).
    await readRpcBody(res, this.seq);
  }

  private async httpRpc(method: string, params: unknown, id?: number): Promise<unknown> {
    const msgId = id ?? ++this.seq;
    const res = await fetch(this.config.url!, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(this.sessionId ? { "mcp-session-id": this.sessionId } : {}), ...this.config.headers },
      body: JSON.stringify({ jsonrpc: "2.0", id: msgId, method, params }),
    });
    if (!res.ok) throw new Error(`MCP ${method} HTTP ${res.status}: ${await res.text()}`);
    return readRpcBody(res, msgId);
  }

  private rpc(method: string, params: unknown): Promise<unknown> {
    if (this.config.transport === "stdio") {
      const id = ++this.seq;
      const payload = JSON.stringify({ jsonrpc: "2.0", id, method, params });
      if (!this.child?.stdin.writable) return Promise.reject(new Error("MCP stdio not connected"));
      return new Promise((resolve, reject) => {
        this.pending.set(id, { resolve, reject });
        this.child!.stdin.write(payload + "\n", (err) => { if (err) { this.pending.delete(id); reject(err); } });
      });
    }
    return this.httpRpc(method, params);
  }

  private async notify(method: string, params: unknown): Promise<void> {
    if (this.config.transport === "stdio") {
      this.child?.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
      return;
    }
    // Notifications carry no id; fire-and-forget POST.
    await fetch(this.config.url!, {
      method: "POST",
      headers: { "content-type": "application/json", ...(this.sessionId ? { "mcp-session-id": this.sessionId } : {}), ...this.config.headers },
      body: JSON.stringify({ jsonrpc: "2.0", method, params }),
    }).catch(() => {});
  }

  private failAll(e: Error): void {
    for (const [, entry] of this.pending) entry.reject(e);
    this.pending.clear();
  }

  getTools(): McpToolDescriptor[] { return this.tools; }
  async callTool(name: string, args: unknown): Promise<unknown> { return this.rpc("tools/call", { name, arguments: args }); }
  async close(): Promise<void> { this.child?.kill(); }
}

async function readRpcBody(res: Response, wantId: number): Promise<unknown> {
  const ct = res.headers.get("content-type") ?? "";
  if (ct.includes("text/event-stream")) {
    const text = await res.text();
    for (const line of text.split("\n")) {
      if (!line.startsWith("data:")) continue;
      try {
        const msg = JSON.parse(line.slice(5).trim()) as RpcMessage;
        if (msg.id === wantId) { if (msg.error) throw new Error(`MCP error ${msg.error.code}: ${msg.error.message}`); return msg.result; }
      } catch { /* keep scanning */ }
    }
    throw new Error(`MCP: no response for request ${wantId}`);
  }
  const j = (await res.json()) as RpcMessage;
  if (j.error) throw new Error(`MCP error ${j.error.code}: ${j.error.message}`);
  return j.result;
}

export async function connectToServer(config: McpServerConfig): Promise<McpClient> {
  const client = new McpClient(config);
  await client.connect();
  return client;
}
export async function loadMcpServers(configs: McpServerConfig[]): Promise<{ name: string; client: McpClient }[]> {
  const out: { name: string; client: McpClient }[] = [];
  for (const c of configs) { try { out.push({ name: c.name, client: await connectToServer(c) }); } catch { /* unreachable server: skip, logged by caller */ } }
  return out;
}
