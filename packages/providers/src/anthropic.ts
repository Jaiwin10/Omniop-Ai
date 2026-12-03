import Anthropic from '@anthropic-ai/sdk';
import { collectStream } from './collect';
import { ProviderError } from './errors';
import { translateError } from './translate';
import type { Finish, GenerateRequest, ModelProvider, StreamEvent, Usage } from './types';

type UsageFields = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};
type RawEvent =
  | { type: 'message_start'; message: { usage?: UsageFields } }
  | { type: 'content_block_delta'; delta: { type: string; text?: string } }
  | { type: 'message_delta'; delta: { stop_reason?: string | null }; usage?: UsageFields }
  | { type: string };

/** The part of the official SDK client the adapter uses (tests inject a stand-in). */
export type AnthropicClientLike = {
  models: { list(params?: Record<string, unknown>): Promise<unknown> };
  messages: {
    create(
      params: Record<string, unknown>,
      options?: { signal?: AbortSignal },
    ): Promise<AsyncIterable<unknown>>;
  };
};

function finishOf(reason: string | null | undefined): Finish {
  if (reason === 'max_tokens' || reason === 'model_context_window_exceeded') return 'length';
  if (reason === 'refusal') return 'refused';
  return 'stop';
}

/**
 * Anthropic through the official `@anthropic-ai/sdk`. Registry provider id: `anthropic`.
 * Sampling parameters are not sent (current models reject them); thinking is left to the
 * model's default and its tokens are billed as output, which the usage reports.
 */
export function createAnthropicProvider(options: {
  apiKey: string;
  client?: AnthropicClientLike;
}): ModelProvider {
  const client =
    options.client ??
    (new Anthropic({ apiKey: options.apiKey, maxRetries: 0 }) as unknown as AnthropicClientLike);

  async function* stream(request: GenerateRequest): AsyncGenerator<StreamEvent> {
    const { signal } = request;
    let events: AsyncIterable<unknown>;
    try {
      events = await client.messages.create(
        {
          model: request.model,
          max_tokens: request.maxOutputTokens,
          stream: true,
          ...(request.system ? { system: request.system } : {}),
          messages: request.turns.map((turn) => ({ role: turn.role, content: turn.text })),
        },
        signal ? { signal } : {},
      );
    } catch (error) {
      throw translateError(error, signal);
    }
    const fields: UsageFields = {};
    let finish: Finish = 'stop';
    let seenUsage = false;
    const usage = (): Usage | null =>
      seenUsage
        ? {
            inputTokens:
              (fields.input_tokens ?? 0) +
              (fields.cache_read_input_tokens ?? 0) +
              (fields.cache_creation_input_tokens ?? 0),
            outputTokens: fields.output_tokens ?? 0,
            cachedInputTokens: fields.cache_read_input_tokens ?? 0,
          }
        : null;
    const merge = (next?: UsageFields) => {
      if (!next) return;
      seenUsage = true;
      for (const key of Object.keys(next) as (keyof UsageFields)[]) {
        if (next[key] !== null && next[key] !== undefined) fields[key] = next[key];
      }
    };
    try {
      for await (const raw of events) {
        if (signal?.aborted) throw new ProviderError('aborted', usage());
        const event = raw as RawEvent;
        if (event.type === 'message_start' && 'message' in event) merge(event.message.usage);
        else if (event.type === 'message_delta' && 'delta' in event && 'usage' in event) {
          merge(event.usage);
          finish = finishOf((event.delta as { stop_reason?: string | null }).stop_reason);
        } else if (event.type === 'content_block_delta' && 'delta' in event) {
          const delta = event.delta as { type: string; text?: string };
          if (delta.type === 'text_delta' && delta.text) yield { type: 'delta', text: delta.text };
        }
      }
    } catch (error) {
      const translated = translateError(error, signal);
      throw new ProviderError(translated.kind, translated.usage ?? usage());
    }
    yield { type: 'done', finish, usage: usage() };
  }

  const provider: ModelProvider = {
    id: 'anthropic',
    stream,
    generate: (request) => collectStream(provider, request),
    health: async () => {
      try {
        await client.models.list({ limit: 1 });
        return true;
      } catch {
        return false;
      }
    },
  };
  return provider;
}
