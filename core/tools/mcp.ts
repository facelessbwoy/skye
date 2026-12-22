// Skye MCP client — stdio + HTTP/SSE transports (from services/mcp/*, trimmed).
import { spawn } from "node:child_process";

export type McpTransport = "stdio" | "http" | "sse";
export type McpServerConfig = { name: string; transport: McpTransport; command?: string; args?: string[]; url?: string; headers?: Record<string, string>; env?: Record<string, string> };
export type McpToolDescriptor = { name: string; description: string; inputSchema: unknown };

export class McpClient {
  private tools: McpToolDescriptor[] = [];
  private seq = 0;
  private pending = new Map<number, (v: unknown) => void>();
  private child: ReturnType<typeof spawn> | null = null;
  constructor(private config: McpServerConfig) {}
  async connect(): Promise<void> {
    if (this.config.transport === "stdio") await this.connectStdio(); else await this.connectHttp();
  }
  private async connectStdio(): Promise<void> {
    const child = spawn(this.config.command!, [...(this.config.args ?? [])], { env: { ...process.env, ...this.config.env }, stdio: ["pipe", "pipe", "pipe"] });
    this.child = child;
    let buf = "";
    child.stdout!.on("data", (d) => { buf += d; for (const line of buf.split("\n").filter(Boolean)) { buf = ""; try { const msg = JSON.parse(line) as { id?: number; result?: unknown }; if (msg.id && this.pending.has(msg.id)) { this.pending.get(msg.id)!(msg.result); this.pending.delete(msg.id); } } catch {} } });
    await this.rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "skye", version: "0.1.0" } });
    const tools = (await this.rpc("tools/list", {})) as { tools?: McpToolDescriptor[] };
    this.tools = tools.tools ?? [];
  }
  private async connectHttp(): Promise<void> {
    const res = await fetch(this.config.url!, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...this.config.headers }, body: JSON.stringify({ jsonrpc: "2.0", id: ++this.seq, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "skye", version: "0.1.0" } } }) });
    const tools = (await this.rpc("tools/list", {})) as { tools?: McpToolDescriptor[] };
    void res;
    this.tools = tools.tools ?? [];
  }
  private rpc(method: string, params: unknown): Promise<unknown> {
    const id = ++this.seq;
    const payload = JSON.stringify({ jsonrpc: "2.0", id, method, params });
    if (this.child?.stdin) this.child.stdin.write(payload + "\n");
    return new Promise((resolve) => this.pending.set(id, resolve));
  }
  getTools(): McpToolDescriptor[] { return this.tools; }
  async callTool(name: string, args: unknown): Promise<unknown> { return this.rpc("tools/call", { name, arguments: args }); }
  async close(): Promise<void> { this.child?.kill(); }
}
export async function connectToServer(config: McpServerConfig): Promise<McpClient> { const client = new McpClient(config); await client.connect(); return client; }
