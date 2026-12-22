// Anthropic adapter — vendor SDK behind the Provider interface (SDK use allowed; no vendor names in prompts).
import Anthropic from "@anthropic-ai/sdk";
import type { Message, AssistantMessage } from "../../../schemas/message.js";
import type { SkyeModelRequest, SkyeModelEvent, ProviderConfig, ProviderModel, ProviderDefinition } from "../types.js";
import { ProviderError, isRetryableStatus } from "../errors.js";

export function toApiMessages(messages: Message[]): Anthropic.MessageParam[] {
  const out: Anthropic.MessageParam[] = [];
  const push = (role: "user" | "assistant", content: string | unknown[]) => {
    const last = out[out.length - 1];
    if (last && last.role === role) {
      const a = typeof last.content === "string" ? [{ type: "text", text: last.content }] : last.content as unknown[];
      const b = typeof content === "string" ? [{ type: "text", text: content }] : content;
      last.content = [...a, ...b] as Anthropic.MessageParam["content"];
      return;
    }
    out.push({ role, content: content as Anthropic.MessageParam["content"] });
  };
  for (const m of messages) {
    if (m.type === "user") push("user", m.message.content as string | unknown[]);
    else if (m.type === "assistant") push("assistant", m.message.content as unknown[]);
    else if (m.type === "attachment") push("user", String((m as { attachment?: { content?: string } }).attachment?.content ?? ""));
  }
  return out;
}

function createClient(config: ProviderConfig): Anthropic {
  const apiKey = config.apiKey ?? process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new ProviderError("Anthropic adapter: set ANTHROPIC_API_KEY (or providers.anthropic.apiKeyEnv in settings)");
  return new Anthropic({ apiKey, baseURL: config.baseUrl });
}

async function* anthropicStream(request: SkyeModelRequest, config: ProviderConfig): AsyncGenerator<SkyeModelEvent> {
  const client = createClient(config);
  const systemBlock: Anthropic.TextBlockParam[] = [{ type: "text", text: request.system.join("\n\n"), cache_control: { type: "ephemeral" } }];
  const stream = client.messages.stream(
    {
      model: request.model,
      max_tokens: request.maxTokens ?? 8192,
      system: systemBlock,
      messages: toApiMessages(request.messages),
      tools: request.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema as Anthropic.Tool.InputSchema })),
    },
    { signal: request.signal },
  );
  try {
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield { type: "text_delta", text: event.delta.text };
    }
  } catch (e) {
    const status = (e as { status?: number }).status;
    throw new ProviderError(String(e), status, status !== undefined && isRetryableStatus(status));
  }
  const final = await stream.finalMessage();
  const msg = final as unknown as { id: string; content: unknown[]; model?: string; stop_reason?: string | null; usage?: Record<string, number> };
  yield {
    type: "message",
    message: {
      type: "assistant",
      uuid: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      message: { id: msg.id, role: "assistant", content: msg.content as never, model: msg.model, stop_reason: msg.stop_reason, usage: msg.usage },
    } as AssistantMessage,
  };
}

export async function anthropicListModels(config: ProviderConfig): Promise<ProviderModel[]> {
  const apiKey = config.apiKey ?? process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new ProviderError("Anthropic adapter: set ANTHROPIC_API_KEY");
  const res = await fetch(`${config.baseUrl.replace(/\/$/, "")}/v1/models`, {
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
  });
  if (!res.ok) throw new ProviderError(`Anthropic models failed: HTTP ${res.status}`, res.status, isRetryableStatus(res.status));
  const j = (await res.json()) as { data?: { id: string; display_name?: string }[] };
  return (j.data ?? []).map((m) => ({ id: m.id, description: m.display_name }));
}

export const anthropic: ProviderDefinition = {
  id: "anthropic",
  displayName: "Anthropic",
  defaultBaseUrl: "https://api.anthropic.com",
  apiKeyEnv: "ANTHROPIC_API_KEY",
  baseUrlEnv: "ANTHROPIC_BASE_URL",
  matchesModel: (model) => /^claude/i.test(model),
  stream: anthropicStream,
  listModels: anthropicListModels,
};
