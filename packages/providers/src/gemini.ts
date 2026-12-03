import { GoogleGenAI } from '@google/genai';
import { collectStream } from './collect';
import { kindForStatus, ProviderError } from './errors';
import type { Finish, GenerateRequest, ModelProvider, StreamEvent, Usage } from './types';

type GeminiChunk = {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: {
    promptTokenCount?: number;
    toolUsePromptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
    cachedContentTokenCount?: number;
  };
};

/** The part of the official SDK client the adapter uses (tests inject a stand-in). */
export type GeminiClientLike = {
  models: {
    generateContentStream(params: Record<string, unknown>): Promise<AsyncIterable<GeminiChunk>>;
    list(params?: Record<string, unknown>): Promise<unknown>;
  };
};

const REFUSALS = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION']);

function finishOf(reason: string | undefined): Finish | undefined {
  if (!reason || reason === 'FINISH_REASON_UNSPECIFIED') return undefined;
  if (reason === 'MAX_TOKENS') return 'length';
  if (REFUSALS.has(reason)) return 'refused';
  return 'stop';
}

/**
 * The least reasoning each generation allows: Gemini 2.x turns thinking off with a zero budget;
 * Gemini 3 and later reject that and take a level instead.
 */
const leastThinking = (model: string) =>
  /^gemini-2\./.test(model) ? { thinkingBudget: 0 } : { thinkingLevel: 'MINIMAL' };

function usageOf(meta: GeminiChunk['usageMetadata']): Usage {
  return {
    inputTokens: (meta?.promptTokenCount ?? 0) + (meta?.toolUsePromptTokenCount ?? 0),
    outputTokens: (meta?.candidatesTokenCount ?? 0) + (meta?.thoughtsTokenCount ?? 0),
    cachedInputTokens: meta?.cachedContentTokenCount ?? 0,
  };
}

function translate(error: unknown, signal?: AbortSignal): ProviderError {
  if (error instanceof ProviderError) return error;
  if (signal?.aborted) return new ProviderError('aborted');
  const status = (error as { status?: unknown })?.status;
  if (typeof status === 'number') return new ProviderError(kindForStatus(status));
  if ((error as { name?: string })?.name === 'AbortError') return new ProviderError('aborted');
  return new ProviderError('unknown');
}

/** Google Gemini through the official `@google/genai` SDK. Registry provider id: `google`. */
export function createGeminiProvider(options: {
  apiKey: string;
  client?: GeminiClientLike;
}): ModelProvider {
  const client =
    options.client ?? (new GoogleGenAI({ apiKey: options.apiKey }) as unknown as GeminiClientLike);

  async function* stream(request: GenerateRequest): AsyncGenerator<StreamEvent> {
    const { signal } = request;
    let chunks: AsyncIterable<GeminiChunk>;
    try {
      chunks = await client.models.generateContentStream({
        model: request.model,
        contents: request.turns.map((turn) => ({
          role: turn.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: turn.text }],
        })),
        config: {
          ...(request.system ? { systemInstruction: request.system } : {}),
          maxOutputTokens: request.maxOutputTokens,
          ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
          thinkingConfig: leastThinking(request.model),
          ...(request.responseFormat === 'json' ? { responseMimeType: 'application/json' } : {}),
          ...(signal ? { abortSignal: signal } : {}),
        },
      });
    } catch (error) {
      throw translate(error, signal);
    }
    let finish: Finish | undefined;
    let usage: Usage | null = null;
    try {
      for await (const chunk of chunks) {
        if (signal?.aborted) throw new ProviderError('aborted', usage);
        if (chunk.promptFeedback?.blockReason) finish = 'refused';
        if (chunk.usageMetadata) usage = usageOf(chunk.usageMetadata);
        const candidate = chunk.candidates?.[0];
        const text = (candidate?.content?.parts ?? [])
          .filter((part) => !part.thought && part.text)
          .map((part) => part.text)
          .join('');
        if (text) {
          yield { type: 'delta', text };
          if (signal?.aborted) throw new ProviderError('aborted', usage);
        }
        finish = finishOf(candidate?.finishReason) ?? finish;
      }
    } catch (error) {
      const translated = translate(error, signal);
      throw new ProviderError(translated.kind, translated.usage ?? usage);
    }
    yield { type: 'done', finish: finish ?? 'stop', usage };
  }

  const provider: ModelProvider = {
    id: 'google',
    stream,
    generate: (request) => collectStream(provider, request),
    health: async () => {
      try {
        await client.models.list({ config: { pageSize: 1 } });
        return true;
      } catch {
        return false;
      }
    },
  };
  return provider;
}
