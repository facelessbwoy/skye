// Skye MCP tool materialization — mcp__<server>__<tool> wrappers (from tools/MCPTool/MCPTool.ts).
import { z } from "zod";
import { buildTool, type Tool } from "./tool.js";
import type { McpClient, McpToolDescriptor } from "./mcp.js";

function formatMcpResult(result: unknown): string {
  const r = result as { content?: unknown[]; isError?: boolean; [k: string]: unknown };
  if (Array.isArray(r?.content)) {
    return r.content.map((c) => { const b = c as { type?: string; text?: string }; return b.type === "text" ? (b.text ?? "") : JSON.stringify(b); }).join("\n");
  }
  return JSON.stringify(r ?? null);
}

export function mcpToolFromDescriptor(serverName: string, descriptor: McpToolDescriptor, client: McpClient): Tool {
  const fullName = `mcp__${serverName}__${descriptor.name}`;
  return buildTool({
    name: fullName,
    inputSchema: z.object({}).passthrough(),
    inputJSONSchema: descriptor.inputSchema as any,
    maxResultSizeChars: 100_000,
    isEnabled: () => true,
    isConcurrencySafe: () => true,
    isReadOnly: () => false,
    userFacingName: () => fullName,
    toAutoClassifierInput: (i: unknown) => i,
    async call(args: any): Promise<any> {
      const result = await client.callTool(descriptor.name, args);
      const text = formatMcpResult(result);
      const isError = (result as { isError?: boolean })?.isError === true;
      return { content: text, isError };
    },
    async description() { return descriptor.description || `MCP tool ${descriptor.name} from server ${serverName}`; },
    async prompt() { return `MCP tool ${fullName}: ${descriptor.description}`; },
    // MCP tools can perform arbitrary remote actions: always require approval by default.
    async checkPermissions() { return { behavior: "ask" as const, message: `MCP tool ${fullName} requires approval` }; },
    mapToolResultToToolResultBlockParam(content, id) { return { type: "tool_result" as const, tool_use_id: id, content: String(content) }; },
  } as any) as Tool;
}
export function materializeMcpTools(servers: { name: string; client: McpClient }[]): Tool[] {
  return servers.flatMap((s) => s.client.getTools().map((d) => mcpToolFromDescriptor(s.name, d, s.client)));
}
