// Provider-routed model caller — the QueryDeps.callModel seam (deps.ts).
// anthropic → verbatim queryModelWithStreaming (prompt caching, retries, thinking intact);
// openai / nvidia / google → ProviderDefinition.stream, translated back into the
// anthropic-shaped stream events the verbatim loop/engine already consume
// (usage tracking via message_start/message_delta/message_stop, UI deltas via content_block_delta).
import { queryModelWithStreaming } from "../../services/api/claude.js";
import { getSettings } from "../../services/settings.js";
import { resolveProviderById, resolveActiveProviderId } from "./registry.js";
import { buildToolSpecs } from "../model.js";

type CallModelArgs = Parameters<typeof queryModelWithStreaming>[0];

export async function* providerCallModel(
  args: CallModelArgs,
): ReturnType<typeof queryModelWithStreaming> {
  const settings = await getSettings(process.cwd());
  const providerId = resolveActiveProviderId(settings);

  // No explicit non-anthropic provider → the verbatim Anthropic stack.
  if (!providerId || providerId === "anthropic") {
    yield* queryModelWithStreaming(args);
    return;
  }

  const { provider, config } = resolveProviderById(providerId, settings);
  const tools = await buildToolSpecs(args.tools);
  const request = {
    model: args.options.model,
    system: Array.from(args.systemPrompt as readonly string[]),
    messages: args.messages,
    tools,
    signal: args.signal,
    ...(args.options.maxOutputTokensOverride
      ? { maxTokens: args.options.maxOutputTokensOverride }
      : {}),
  };

  // Synthetic anthropic stream envelope: engine tracks usage/stop_reason off these.
  yield {
    type: "stream_event",
    event: { type: "message_start", message: { usage: { input_tokens: 0, output_tokens: 0 } } },
  };
  for await (const ev of provider.stream(request, config)) {
    if (ev.type === "text_delta") {
      yield {
        type: "stream_event",
        event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: ev.text } },
      };
      continue;
    }
    const msg = ev.message;
    const inner = msg.message as { usage?: Record<string, number>; stop_reason?: string | null };
    yield {
      type: "stream_event",
      event: {
        type: "message_delta",
        delta: { stop_reason: inner.stop_reason ?? "end_turn" },
        usage: inner.usage ?? { output_tokens: 0 },
      },
    };
    yield { type: "stream_event", event: { type: "message_stop" } };
    yield msg;
  }
}
