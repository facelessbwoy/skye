// Google Gemini adapter — native REST streaming translated to Skye's internal schema.
import type { Message, AssistantMessage, ContentBlock } from "../../../schemas/message.js";
import type { SkyeModelRequest, SkyeModelEvent, ProviderConfig, ProviderModel, ProviderDefinition } from "../types.js";
import { readSSE } from "../sse.js";
import { providerHttpError } from "../errors.js";

type GooglePart = { text?: string; functionCall?: { name: string; args: Record<string, unknown> }; functionResponse?: { name: string; response: Record<string, unknown> } };
type GoogleContent = { role: "user" | "model"; parts: GooglePart[] };

function findToolName(messages: Message[], toolUseId: string): string | undefined {
  for (const m of messages) {
    if (m.type !== "assistant") continue;
    for (const b of m.message.content as unknown as ContentBlock[]) {
      if (b.type === "tool_use") {
        const t = b as { id: string; name: string };
        if (t.id === toolUseId) return t.name;
      }
    }
  }
  return undefined;
}

export function toGoogleContents(messages: Message[]): GoogleContent[] {
  const out: GoogleContent[] = [];
  const push = (role: GoogleContent["role"], parts: GooglePart[]) => {
    const last = out[out.length - 1];
    if (last && last.role === role) { last.parts.push(...parts); return; }
    out.push({ role, parts });
  };
  for (const m of messages) {
    if (m.type === "attachment") {
      const text = (m as { attachment?: { content?: string } }).attachment?.content ?? "";
      if (text) push("user", [{ text }]);
      continue;
    }
    if (m.type === "user") {
      const content = m.message.content;
      if (typeof content === "string") { push("user", [{ text: content }]); continue; }
      for (const b of content as ContentBlock[]) {
        if (b.type === "text") push("user", [{ text: (b as { text: string }).text }]);
        else if (b.type === "tool_result") {
          const r = b as { tool_use_id: string; content?: unknown };
          const name = findToolName(messages, r.tool_use_id) ?? "unknown_tool";
          const response = typeof r.content === "string" ? { result: r.content } : (r.content as Record<string, unknown>) ?? {};
          push("user", [{ functionResponse: { name, response } }]);
        }
      }
      continue;
    }
    if (m.type === "assistant") {
      const parts: GooglePart[] = [];
      for (const b of m.message.content as unknown as ContentBlock[]) {
        if (b.type === "text") parts.push({ text: (b as { text: string }).text });
        else if (b.type === "tool_use") {
          const t = b as { name: string; input: unknown };
          parts.push({ functionCall: { name: t.name, args: (t.input ?? {}) as Record<string, unknown> } });
        }
      }
      if (parts.length) push("model", parts);
    }
  }
  return out;
}

export function buildGoogleRequest(request: SkyeModelRequest): Record<string, unknown> {
  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: request.system.join("\n\n") }] },
    contents: toGoogleContents(request.messages),
  };
  if (request.tools.length) {
    body.tools = [{ functionDeclarations: request.tools.map((t) => ({ name: t.name, description: t.description, parameters: t.inputSchema })) }];
  }
  if (request.maxTokens) body.generationConfig = { maxOutputTokens: request.maxTokens };
  return body;
}

async function* googleStream(request: SkyeModelRequest, config: ProviderConfig): AsyncGenerator<SkyeModelEvent> {
  const base = config.baseUrl.replace(/\/$/, "");
  const url = `${base}/models/${encodeURIComponent(request.model)}:streamGenerateContent?alt=sse`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...(config.apiKey ? { "x-goog-api-key": config.apiKey } : {}), ...config.headers },
    body: JSON.stringify(buildGoogleRequest(request)),
    signal: request.signal,
  });
  if (!res.ok) throw providerHttpError("google", "streamGenerateContent", res, await res.text().catch(() => ""));

  const text: string[] = [];
  const calls: { id: string; name: string; input: Record<string, unknown> }[] = [];
  let finishReason: string | undefined;
  let usage: { input_tokens: number; output_tokens: number } | undefined;

  for await (const data of readSSE(res)) {
    let j: {
      candidates?: { content?: { parts?: GooglePart[] }; finishReason?: string }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    try { j = JSON.parse(data); } catch { continue; }
    const candidate = j.candidates?.[0];
    for (const part of candidate?.content?.parts ?? []) {
      if (part.text) { text.push(part.text); yield { type: "text_delta", text: part.text }; }
      if (part.functionCall) calls.push({ id: `call_${crypto.randomUUID().slice(0, 12)}`, name: part.functionCall.name, input: part.functionCall.args ?? {} });
    }
    if (candidate?.finishReason) finishReason = candidate.finishReason;
    if (j.usageMetadata) usage = { input_tokens: j.usageMetadata.promptTokenCount ?? 0, output_tokens: j.usageMetadata.candidatesTokenCount ?? 0 };
  }

  const blocks: ContentBlock[] = [];
  const joined = text.join("");
  if (joined) blocks.push({ type: "text", text: joined });
  for (const c of calls) blocks.push({ type: "tool_use", id: c.id, name: c.name, input: c.input });
  const stopMap: Record<string, string> = { STOP: "end_turn", MAX_TOKENS: "max_tokens", SAFETY: "end_turn", OTHER: "end_turn" };
  const message: AssistantMessage = {
    type: "assistant",
    uuid: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    message: {
      id: `gm_${crypto.randomUUID()}`,
      role: "assistant",
      content: blocks as never,
      model: request.model,
      stop_reason: finishReason ? (stopMap[finishReason] ?? "end_turn") : null,
      usage: usage ?? { input_tokens: 0, output_tokens: 0 },
    },
  } as AssistantMessage;
  yield { type: "message", message };
}

export async function googleListModels(config: ProviderConfig): Promise<ProviderModel[]> {
  const base = config.baseUrl.replace(/\/$/, "");
  const res = await fetch(`${base}/models`, { headers: config.apiKey ? { "x-goog-api-key": config.apiKey } : {} });
  if (!res.ok) throw providerHttpError("google", "models", res, await res.text().catch(() => ""));
  const j = (await res.json()) as { models?: { name?: string; displayName?: string; description?: string; supportedGenerationMethods?: string[] }[] };
  return (j.models ?? [])
    .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes("generateContent"))
    .map((m) => ({ id: (m.name ?? "").replace(/^models\//, ""), description: m.description ?? m.displayName }));
}

export const google: ProviderDefinition = {
  id: "google",
  displayName: "Google Gemini",
  defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
  apiKeyEnv: "GOOGLE_API_KEY",
  baseUrlEnv: "GOOGLE_BASE_URL",
  matchesModel: (model) => /^(gemini|gemma|learnlm)/i.test(model),
  stream: googleStream,
  listModels: googleListModels,
};
