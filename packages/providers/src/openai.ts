import OpenAI from 'openai';
import { collectStream } from './collect';
import { ProviderError } from './errors';
import { translateError } from './translate';
import type { Finish, GenerateRequest, ModelProvider, StreamEvent, Usage } from './types';

type Chunk = {
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number } | null;
  } | null;
};

/** The part of the official SDK client the adapter uses (tests inject a stand-in). */
export type OpenAIClientLike = {
  models: { list(params?: Record<string, unknown>): Promise<unknown> };
  chat: {
    completions: {
      create(
        params: Record<string, unknown>,
        options?: { signal?: AbortSignal },
      ): Promise<AsyncIterable<unknown>>;
    };
  };
};

function finishOf(reason: string | null | undefined): Finish | undefined {
  if (!reason) return undefined;
  if (reason === 'length') return 'length';
  if (reason === 'content_filter') return 'refused';
  return 'stop';
}

/** OpenAI through the official `openai` SDK (Chat Completions). Registry provider id: `openai`. */
export function createOpenAIProvider(options: {
  apiKey: string;
  client?: OpenAIClientLike;
}): ModelProvider {
  const client =
    options.client ??
    (new OpenAI({ apiKey: options.apiKey, maxRetries: 0 }) as unknown as OpenAIClientLike);

  async function* stream(request: GenerateRequest): AsyncGenerator<StreamEvent> {
    const { signal } = request;
    let chunks: AsyncIterable<unknown>;
    try {
      chunks = await client.chat.completions.create(
        {
          model: request.model,
          max_completion_tokens: request.maxOutputTokens,
          stream: true,
          stream_options: { include_usage: true },
          messages: [
            ...(request.system ? [{ role: 'system', content: request.system }] : []),
            ...request.turns.map((turn) => ({ role: turn.role, content: turn.text })),
          ],
          ...(request.responseFormat === 'json'
            ? { response_format: { type: 'json_object' } }
            : {}),
        },
        signal ? { signal } : {},
      );
    } catch (error) {
      throw translateError(error, signal);
    }
    let finish: Finish | undefined;
    let usage: Usage | null = null;
    try {
      for await (const raw of chunks) {
        if (signal?.aborted) throw new ProviderError('aborted', usage);
        const chunk = raw as Chunk;
        if (chunk.usage) {
          usage = {
            inputTokens: chunk.usage.prompt_tokens ?? 0,
            outputTokens: chunk.usage.completion_tokens ?? 0,
            cachedInputTokens: chunk.usage.prompt_tokens_details?.cached_tokens ?? 0,
          };
        }
        const choice = chunk.choices?.[0];
        if (choice?.delta?.content) yield { type: 'delta', text: choice.delta.content };
        finish = finishOf(choice?.finish_reason) ?? finish;
      }
    } catch (error) {
      const translated = translateError(error, signal);
      throw new ProviderError(translated.kind, translated.usage ?? usage);
    }
    yield { type: 'done', finish: finish ?? 'stop', usage };
  }

  const provider: ModelProvider = {
    id: 'openai',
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
