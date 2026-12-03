import { describe, expect, it, vi } from 'vitest';
import { createGeminiProvider, type GeminiClientLike } from './gemini';
import type { StreamEvent } from './types';

type Chunk = Record<string, unknown>;

function client(chunks: Chunk[] | (() => never)) {
  const calls: Record<string, unknown>[] = [];
  const fake: GeminiClientLike = {
    models: {
      generateContentStream: vi.fn(async (params: Record<string, unknown>) => {
        calls.push(params);
        if (typeof chunks === 'function') chunks();
        return (async function* () {
          for (const chunk of chunks as Chunk[]) yield chunk;
        })();
      }),
      list: vi.fn(async () => ({ page: [] })),
    },
  };
  return { fake, calls };
}

const text = (t: string, extra: Chunk = {}) => ({
  candidates: [{ content: { role: 'model', parts: [{ text: t }] }, ...extra }],
});

async function collect(events: AsyncIterable<StreamEvent>) {
  const out: StreamEvent[] = [];
  for await (const event of events) out.push(event);
  return out;
}

const request = {
  model: 'gemini-2.5-flash-lite',
  system: 'Be brief.',
  turns: [
    { role: 'user' as const, text: 'Hi' },
    { role: 'assistant' as const, text: 'Hello!' },
    { role: 'user' as const, text: 'Price?' },
  ],
  maxOutputTokens: 64,
};

describe('Gemini adapter', () => {
  it('sends the conversation with the system instruction and thinking off', async () => {
    const { fake, calls } = client([text('ok', { finishReason: 'STOP' })]);
    await collect(createGeminiProvider({ apiKey: 'k', client: fake }).stream(request));
    expect(calls[0]).toMatchObject({
      model: 'gemini-2.5-flash-lite',
      contents: [
        { role: 'user', parts: [{ text: 'Hi' }] },
        { role: 'model', parts: [{ text: 'Hello!' }] },
        { role: 'user', parts: [{ text: 'Price?' }] },
      ],
      config: {
        systemInstruction: 'Be brief.',
        maxOutputTokens: 64,
        thinkingConfig: { thinkingBudget: 0 },
      },
    });
  });

  it('asks for JSON when the request wants structured output', async () => {
    const { fake, calls } = client([text('{}', { finishReason: 'STOP' })]);
    await collect(
      createGeminiProvider({ apiKey: 'k', client: fake }).stream({
        ...request,
        responseFormat: 'json',
      }),
    );
    expect((calls[0]?.config as Record<string, unknown> | undefined)?.responseMimeType).toBe(
      'application/json',
    );
    const { fake: plain, calls: plainCalls } = client([text('hi', { finishReason: 'STOP' })]);
    await collect(createGeminiProvider({ apiKey: 'k', client: plain }).stream(request));
    expect(
      (plainCalls[0]?.config as Record<string, unknown> | undefined)?.responseMimeType,
    ).toBeUndefined();
  });

  it('keeps thinking minimal on Gemini 3 models, whose API rejects a zero budget', async () => {
    const { fake, calls } = client([text('ok', { finishReason: 'STOP' })]);
    await collect(
      createGeminiProvider({ apiKey: 'k', client: fake }).stream({
        ...request,
        model: 'gemini-3.5-flash-lite',
      }),
    );
    expect((calls[0]?.config as Record<string, unknown> | undefined)?.thinkingConfig).toEqual({
      thinkingLevel: 'MINIMAL',
    });
  });

  it('streams text as deltas and maps usage, counting thinking as output', async () => {
    const { fake } = client([
      text('Hel'),
      text('lo', { finishReason: 'STOP' }),
      {
        usageMetadata: {
          promptTokenCount: 12,
          toolUsePromptTokenCount: 3,
          candidatesTokenCount: 4,
          thoughtsTokenCount: 6,
          cachedContentTokenCount: 2,
        },
      },
    ]);
    const events = await collect(
      createGeminiProvider({ apiKey: 'k', client: fake }).stream(request),
    );
    expect(events).toEqual([
      { type: 'delta', text: 'Hel' },
      { type: 'delta', text: 'lo' },
      {
        type: 'done',
        finish: 'stop',
        usage: { inputTokens: 15, outputTokens: 10, cachedInputTokens: 2 },
      },
    ]);
  });

  it.each([
    ['MAX_TOKENS', 'length'],
    ['SAFETY', 'refused'],
    ['PROHIBITED_CONTENT', 'refused'],
    ['STOP', 'stop'],
  ])('finish reason %s becomes %s', async (reason, finish) => {
    const { fake } = client([text('x', { finishReason: reason })]);
    const events = await collect(
      createGeminiProvider({ apiKey: 'k', client: fake }).stream(request),
    );
    expect(events.at(-1)).toMatchObject({ type: 'done', finish });
  });

  it('a blocked prompt is a refusal with no usage', async () => {
    const { fake } = client([{ promptFeedback: { blockReason: 'SAFETY' } }]);
    const events = await collect(
      createGeminiProvider({ apiKey: 'k', client: fake }).stream(request),
    );
    expect(events).toEqual([{ type: 'done', finish: 'refused', usage: null }]);
  });

  it.each([
    [429, 'rate_limited'],
    [401, 'auth'],
    [403, 'auth'],
    [500, 'unavailable'],
    [503, 'unavailable'],
    [400, 'invalid_request'],
  ])('HTTP %i becomes %s', async (status, kind) => {
    const { fake } = client(() => {
      throw Object.assign(new Error('upstream said no'), { status });
    });
    await expect(
      collect(createGeminiProvider({ apiKey: 'k', client: fake }).stream(request)),
    ).rejects.toMatchObject({ kind });
  });

  it('an aborted signal stops the stream with an aborted error', async () => {
    const controller = new AbortController();
    const { fake } = client([text('a'), text('b'), text('c')]);
    const seen: StreamEvent[] = [];
    await expect(async () => {
      for await (const event of createGeminiProvider({ apiKey: 'k', client: fake }).stream({
        ...request,
        signal: controller.signal,
      })) {
        seen.push(event);
        controller.abort();
      }
    }).rejects.toMatchObject({ kind: 'aborted' });
    expect(seen).toEqual([{ type: 'delta', text: 'a' }]);
  });

  it('error messages never carry the prompt', async () => {
    const { fake } = client(() => {
      throw Object.assign(new Error('bad request about Price?'), { status: 400 });
    });
    const error = await collect(
      createGeminiProvider({ apiKey: 'k', client: fake }).stream(request),
    ).catch((caught: Error) => caught);
    expect((error as Error).message).not.toContain('Price?');
  });
});
