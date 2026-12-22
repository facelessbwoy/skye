// OpenAI-compatible streaming engine — used by every preset folder (openai, Nvidia NIM, ollama, …).
import { readSSE } from "../sse.js";
import { providerHttpError } from "../errors.js";
import type { SkyeModelRequest, SkyeModelEvent, ProviderConfig, ProviderModel } from "../types.js";
import { toOpenAIMessages, toOpenAITools, buildOpenAIAssistantMessage, type OpenAIToolCallAcc, type OpenAIUsage } from "./translator.js";

function headers(config: ProviderConfig): Record<string, string> {
  return { "content-type": "application/json", ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}), ...config.headers };
}

export async function* openAICompatibleStream(request: SkyeModelRequest, config: ProviderConfig): AsyncGenerator<SkyeModelEvent> {
  const body = {
    model: request.model,
    messages: toOpenAIMessages(request.messages),
    ...(request.tools.length ? { tools: toOpenAITools(request.tools) } : {}),
    stream: true,
    stream_options: { include_usage: true },
    ...(request.maxTokens ? { max_tokens: request.maxTokens } : {}),
  };
  const res = await fetch(`${config.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: headers(config),
    body: JSON.stringify(body),
    signal: request.signal,
  });
  if (!res.ok) throw providerHttpError("openai-compatible", "chat.completions", res, await res.text().catch(() => ""));

  const text: string[] = [];
  const calls = new Map<number, OpenAIToolCallAcc>();
  let id: string | undefined;
  let model: string | undefined;
  let finishReason: string | null | undefined;
  let usage: OpenAIUsage | undefined;

  for await (const data of readSSE(res)) {
    if (data === "[DONE]") break;
    let j: { id?: string; model?: string; choices?: { delta?: { content?: string; tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[] }; finish_reason?: string | null }[]; usage?: OpenAIUsage };
    try { j = JSON.parse(data); } catch { continue; }
    id ??= j.id;
    model ??= j.model;
    const choice = j.choices?.[0];
    const delta = choice?.delta;
    if (delta?.content) { text.push(delta.content); yield { type: "text_delta", text: delta.content }; }
    for (const tc of delta?.tool_calls ?? []) {
      const acc = calls.get(tc.index) ?? { index: tc.index, args: "" };
      if (tc.id) acc.id = tc.id;
      if (tc.function?.name) acc.name = (acc.name ?? "") + tc.function.name;
      if (tc.function?.arguments) acc.args += tc.function.arguments;
      calls.set(tc.index, acc);
    }
    if (choice?.finish_reason) finishReason = choice.finish_reason;
    if (j.usage) usage = j.usage;
  }
  yield { type: "message", message: buildOpenAIAssistantMessage({ id, model, text, calls: [...calls.values()], finishReason, usage }) };
}

export async function openAICompatibleListModels(config: ProviderConfig): Promise<ProviderModel[]> {
  const res = await fetch(`${config.baseUrl.replace(/\/$/, "")}/models`, { headers: headers(config) });
  if (!res.ok) throw providerHttpError("openai-compatible", "models", res, await res.text().catch(() => ""));
  const j = (await res.json()) as { data?: { id: string; owned_by?: string }[] };
  return (j.data ?? []).map((m) => ({ id: m.id, ownedBy: m.owned_by }));
}
