// Provider bridge tests — stub wire servers only (mocks never ship in product code).
import test from "node:test";
import assert from "node:assert/strict";
import { startStub, sse } from "./helpers/stubServer.js";
import { openAICompatibleStream, openAICompatibleListModels } from "../core/api/provider/openaiCompatible/engine.js";
import { toOpenAIMessages, toOpenAITools } from "../core/api/provider/openaiCompatible/translator.js";
import { google, toGoogleContents, buildGoogleRequest } from "../core/api/provider/google/google.js";
import { PROVIDERS, resolveModelProvider, getProvider, inferProvider } from "../core/api/provider/registry.js";
import type { SkyeModelRequest } from "../core/api/provider/types.js";
import type { Message, AssistantMessage } from "../core/schemas/message.js";

function userMessage(content: string | unknown[]): Message {
  return { type: "user", uuid: "u1", timestamp: new Date().toISOString(), message: { role: "user", content } } as Message;
}
function assistantWithBlocks(blocks: unknown[]): Message {
  return { type: "assistant", uuid: "a1", timestamp: new Date().toISOString(), message: { id: "m1", role: "assistant", content: blocks } } as unknown as Message;
}
function baseRequest(messages: Message[], tools: SkyeModelRequest["tools"] = []): SkyeModelRequest {
  return { model: "test-model", system: ["You are Skye."], messages, tools, signal: new AbortController().signal };
}
async function collect(req: SkyeModelRequest, cfg: { baseUrl: string }) {
  const events = [];
  for await (const e of openAICompatibleStream(req, cfg)) events.push(e);
  return events;
}

test("openai-compatible: streams text deltas then final message with tool_use", async () => {
  const stub = await startStub((_req, res) => {
    sse(res, [
      JSON.stringify({ id: "c1", model: "stub-1", choices: [{ delta: { content: "Hello " } }] }),
      JSON.stringify({ id: "c1", model: "stub-1", choices: [{ delta: { content: "world" } }] }),
      JSON.stringify({ id: "c1", choices: [{ delta: { tool_calls: [{ index: 0, id: "call_9", function: { name: "FileRead", arguments: "" } }] } }] }),
      JSON.stringify({ id: "c1", choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '{"file_path":"a.txt"}' } }] } }] }),
      JSON.stringify({ id: "c1", choices: [{ delta: {}, finish_reason: "tool_calls" }], usage: { prompt_tokens: 11, completion_tokens: 7 } }),
      "[DONE]",
    ]);
  });
  try {
    const events = await collect(baseRequest([userMessage("hi")], [{ name: "FileRead", description: "read", inputSchema: { type: "object" } }]), { baseUrl: stub.url });
    const deltas = events.filter((e) => e.type === "text_delta");
    assert.deepEqual(deltas.map((d) => (d as { text: string }).text).join(""), "Hello world");
    const final = events.find((e) => e.type === "message");
    assert.ok(final, "final message event");
    const msg = final!.message as AssistantMessage;
    const blocks = msg.message.content as unknown as { type: string; name?: string; input?: unknown; id?: string }[];
    const call = blocks.find((b) => b.type === "tool_use");
    assert.equal(call?.name, "FileRead");
    assert.deepEqual(call?.input, { file_path: "a.txt" });
    assert.equal(call?.id, "call_9");
    assert.equal(msg.message.stop_reason, "tool_use");
    assert.deepEqual(msg.message.usage, { input_tokens: 11, output_tokens: 7 });
  } finally { await stub.close(); }
});

test("openai-compatible: listModels maps /models", async () => {
  const stub = await startStub((_req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ data: [{ id: "model-a", owned_by: "x" }, { id: "model-b" }] }));
  });
  try {
    const models = await openAICompatibleListModels({ baseUrl: stub.url });
    assert.deepEqual(models.map((m) => m.id), ["model-a", "model-b"]);
  } finally { await stub.close(); }
});

test("translator: internal tool_use/tool_result map to OpenAI wire roles", () => {
  const msgs = [
    userMessage("run it"),
    assistantWithBlocks([{ type: "text", text: "running" }, { type: "tool_use", id: "call_1", name: "Bash", input: { command: "ls" } }]),
    userMessage([{ type: "tool_result", tool_use_id: "call_1", content: "ok" }]),
  ];
  const out = toOpenAIMessages(msgs);
  assert.equal(out[0]!.role, "user");
  assert.equal(out[1]!.role, "assistant");
  assert.equal(out[1]!.tool_calls?.[0]!.function.name, "Bash");
  assert.equal(out[1]!.tool_calls?.[0]!.function.arguments, '{"command":"ls"}');
  assert.equal(out[2]!.role, "tool");
  assert.equal((out[2] as { tool_call_id: string }).tool_call_id, "call_1");
  const tools = toOpenAITools([{ name: "Bash", description: "run", inputSchema: { type: "object" } }]);
  assert.equal(tools[0]!.function.parameters.type, "object");
});

test("google: functionCall/functionResponse translation + stream", async () => {
  // request-side translation
  const msgs = [
    userMessage("hi"),
    assistantWithBlocks([{ type: "text", text: "checking" }, { type: "tool_use", id: "call_x", name: "Glob", input: { pattern: "*.ts" } }]),
    userMessage([{ type: "tool_result", tool_use_id: "call_x", content: "file.ts" }]),
  ];
  const contents = toGoogleContents(msgs);
  assert.equal(contents[0]!.role, "user");
  assert.equal(contents[1]!.role, "model");
  assert.equal(contents[1]!.parts[1]!.functionCall?.name, "Glob");
  assert.equal(contents[2]!.parts[0]!.functionResponse?.name, "Glob");
  assert.deepEqual(contents[2]!.parts[0]!.functionResponse?.response, { result: "file.ts" });
  const body = buildGoogleRequest(baseRequest(msgs, [{ name: "Glob", description: "find files", inputSchema: { type: "object" } }]));
  assert.ok(Array.isArray((body as { tools: unknown[] }).tools));
  assert.ok((body as { systemInstruction: unknown }).systemInstruction);

  // response-side streaming
  const stub = await startStub((_req, res) => {
    sse(res, [
      JSON.stringify({ candidates: [{ content: { parts: [{ text: "Gemini " }, { text: "says hi" }] } }] }),
      JSON.stringify({ candidates: [{ content: { parts: [{ functionCall: { name: "Glob", args: { pattern: "*.tsx" } } }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 9 } }),
    ]);
  });
  try {
    const events = [];
    for await (const e of google.stream(baseRequest([userMessage("hi")]), { baseUrl: stub.url })) events.push(e);
    assert.equal(events.filter((e) => e.type === "text_delta").length, 2);
    const final = events.find((e) => e.type === "message")!.message as AssistantMessage;
    const blocks = final.message.content as unknown as { type: string; name?: string; input?: unknown }[];
    assert.equal(blocks.find((b) => b.type === "text") && true, true);
    assert.equal(blocks.find((b) => b.type === "tool_use")?.name, "Glob");
    assert.deepEqual(final.message.usage, { input_tokens: 20, output_tokens: 9 });
    assert.equal(final.message.stop_reason, "end_turn");
  } finally { await stub.close(); }
});

test("registry: no hardcoded model ids — throws guidance when unconfigured", () => {
  const prevModel = process.env.SKYE_MODEL;
  const prevProvider = process.env.SKYE_PROVIDER;
  delete process.env.SKYE_MODEL;
  delete process.env.SKYE_PROVIDER;
  try {
    assert.throws(() => resolveModelProvider({}), /No model configured/);
    assert.throws(() => resolveModelProvider({ model: "some-model" }), /No provider configured/);
    assert.equal(inferProvider("claude-any")?.id, "anthropic");
    assert.equal(inferProvider("gpt-any")?.id, "openai");
    assert.equal(inferProvider("gemini-any")?.id, "google");
    assert.equal(inferProvider("meta/llama-3"), undefined, "NIM never auto-infers (explicit provider only)");
    assert.equal(getProvider("nvidia")?.defaultBaseUrl, "https://integrate.api.nvidia.com/v1");
    assert.ok(PROVIDERS.every((p) => typeof p.listModels === "function"));
  } finally {
    if (prevModel !== undefined) process.env.SKYE_MODEL = prevModel;
    if (prevProvider !== undefined) process.env.SKYE_PROVIDER = prevProvider;
  }
});

test("registry: explicit provider + settings resolution", () => {
  const resolved = resolveModelProvider({ model: "my-deployed-model", provider: "nvidia", providers: { nvidia: { baseUrl: "http://nim.local/v1", apiKeyEnv: "NVIDIA_API_KEY" } } });
  assert.equal(resolved.provider.id, "nvidia");
  assert.equal(resolved.config.baseUrl, "http://nim.local/v1");
  assert.equal(resolved.model, "my-deployed-model");
});
