import { describe, expect, it, vi } from 'vitest';
import { type AnthropicClientLike, createAnthropicProvider } from './anthropic';
import { ProviderError } from './errors';
import { createOpenAIProvider, type OpenAIClientLike } from './openai';
import { providerFor } from './registry';
import type { GenerateRequest, StreamEvent } from './types';

async function collect(events: AsyncIterable<StreamEvent>) {
  const out: StreamEvent[] = [];
  for await (const event of events) out.push(event);
  return out;
}
const request: GenerateRequest = {
  model: 'm',
  system: 'Answer briefly.',
  turns: [{ role: 'user', text: 'Capital of France?' }],
  maxOutputTokens: 64,
  temperature: 0,
};
const stream = (events: unknown[]) =>
  (async function* () {
    for (const event of events) yield event;
  })();
const failing = (status: number) => {
  const error = Object.assign(new Error('provider said no to key sk-secret-123'), { status });
  return vi.fn(async () => {
    throw error;
  });
};

describe('Anthropic adapter', () => {
  const events = (stop: string) => [
    {
      type: 'message_start',
      message: {
        usage: {
          input_tokens: 10,
          cache_read_input_tokens: 90,
          cache_creation_input_tokens: 0,
          output_tokens: 1,
        },
      },
    },
    { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'hm' } },
    { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Par' } },
    { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'is' } },
    {
      type: 'message_delta',
      delta: { stop_reason: stop },
      usage: {
        output_tokens: 7,
        input_tokens: null,
        cache_read_input_tokens: null,
        cache_creation_input_tokens: null,
      },
    },
    { type: 'message_stop' },
  ];
  const client = (
    create: AnthropicClientLike['messages']['create'],
    list: AnthropicClientLike['models']['list'] = async () => ({}),
  ) => ({ models: { list }, messages: { create } });

  it('streams text only, with cached input counted inside input, and no temperature sent', async () => {
    const create = vi.fn(async () => stream(events('end_turn')));
    const out = await collect(
      createAnthropicProvider({ apiKey: 'k', client: client(create) }).stream(request),
    );
    expect(out).toEqual([
      { type: 'delta', text: 'Par' },
      { type: 'delta', text: 'is' },
      {
        type: 'done',
        finish: 'stop',
        usage: { inputTokens: 100, outputTokens: 7, cachedInputTokens: 90 },
      },
    ]);
    const [params] = create.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(params).toMatchObject({
      model: 'm',
      max_tokens: 64,
      stream: true,
      system: 'Answer briefly.',
      messages: [{ role: 'user', content: 'Capital of France?' }],
    });
    expect(params).not.toHaveProperty('temperature');
  });

  it('maps stop reasons and failures without leaking the key', async () => {
    const length = await collect(
      createAnthropicProvider({
        apiKey: 'k',
        client: client(vi.fn(async () => stream(events('max_tokens')))),
      }).stream(request),
    );
    expect(length.at(-1)).toMatchObject({ finish: 'length' });
    const refused = await collect(
      createAnthropicProvider({
        apiKey: 'k',
        client: client(vi.fn(async () => stream(events('refusal')))),
      }).stream(request),
    );
    expect(refused.at(-1)).toMatchObject({ finish: 'refused' });
    const error = await collect(
      createAnthropicProvider({ apiKey: 'k', client: client(failing(401)) }).stream(request),
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect((error as ProviderError).kind).toBe('auth');
    expect(String(error)).not.toContain('sk-secret');
  });
});

describe('OpenAI adapter', () => {
  const chunks = (finish: string) => [
    { choices: [{ index: 0, delta: { role: 'assistant', content: 'Par' }, finish_reason: null }] },
    { choices: [{ index: 0, delta: { content: 'is' }, finish_reason: finish }] },
    {
      choices: [],
      usage: {
        prompt_tokens: 100,
        completion_tokens: 7,
        prompt_tokens_details: { cached_tokens: 40 },
      },
    },
  ];
  const client = (
    create: OpenAIClientLike['chat']['completions']['create'],
    list: OpenAIClientLike['models']['list'] = async () => ({}),
  ) => ({ models: { list }, chat: { completions: { create } } });

  it('checks a key by listing models, and says no when the key is refused', async () => {
    const ok = createOpenAIProvider({ apiKey: 'k', client: client(vi.fn(), async () => ({})) });
    expect(await ok.health()).toBe(true);
    const refused = createOpenAIProvider({ apiKey: 'k', client: client(vi.fn(), failing(401)) });
    expect(await refused.health()).toBe(false);
  });

  it('streams text and reports usage from the final chunk', async () => {
    const create = vi.fn(async () => stream(chunks('stop')));
    const out = await collect(
      createOpenAIProvider({ apiKey: 'k', client: client(create) }).stream(request),
    );
    expect(out).toEqual([
      { type: 'delta', text: 'Par' },
      { type: 'delta', text: 'is' },
      {
        type: 'done',
        finish: 'stop',
        usage: { inputTokens: 100, outputTokens: 7, cachedInputTokens: 40 },
      },
    ]);
    const [params] = create.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(params).toMatchObject({
      model: 'm',
      max_completion_tokens: 64,
      stream: true,
      stream_options: { include_usage: true },
      messages: [
        { role: 'system', content: 'Answer briefly.' },
        { role: 'user', content: 'Capital of France?' },
      ],
    });
  });

  it('maps finish reasons and rate limits', async () => {
    const filtered = await collect(
      createOpenAIProvider({
        apiKey: 'k',
        client: client(vi.fn(async () => stream(chunks('content_filter')))),
      }).stream(request),
    );
    expect(filtered.at(-1)).toMatchObject({ finish: 'refused' });
    const error = await collect(
      createOpenAIProvider({ apiKey: 'k', client: client(failing(429)) }).stream(request),
    ).catch((e: unknown) => e);
    expect((error as ProviderError).kind).toBe('rate_limited');
    expect(String(error)).not.toContain('sk-secret');
  });
});

describe('providerFor', () => {
  it('maps registry providers to adapters and refuses the rest', () => {
    expect(providerFor('google', 'k').id).toBe('google');
    expect(providerFor('anthropic', 'k').id).toBe('anthropic');
    expect(providerFor('openai', 'k').id).toBe('openai');
    expect(() => providerFor('deepseek', 'k')).toThrow('no adapter for provider deepseek');
  });
});
