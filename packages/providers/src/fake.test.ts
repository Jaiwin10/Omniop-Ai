import { describe, expect, it } from 'vitest';
import { ProviderError } from './errors';
import { createFakeProvider } from './fake';
import type { StreamEvent } from './types';

const request = (text: string, signal?: AbortSignal) => ({
  model: 'fake-model',
  turns: [{ role: 'user' as const, text }],
  maxOutputTokens: 100,
  ...(signal ? { signal } : {}),
});

async function collect(events: AsyncIterable<StreamEvent>) {
  const out: StreamEvent[] = [];
  for await (const event of events) out.push(event);
  return out;
}

describe('fake provider', () => {
  it('echoes the last user turn in three deltas, then reports usage', async () => {
    const events = await collect(createFakeProvider({ delayMs: 0 }).stream(request('hello')));
    const deltas = events.filter((e) => e.type === 'delta');
    expect(deltas).toHaveLength(3);
    expect(deltas.map((d) => (d.type === 'delta' ? d.text : '')).join('')).toBe('You said: hello');
    expect(events.at(-1)).toEqual({
      type: 'done',
      finish: 'stop',
      usage: { inputTokens: 5, outputTokens: 15, cachedInputTokens: 0 },
    });
  });

  it('follows a script, including an error after some deltas', async () => {
    const provider = createFakeProvider({
      delayMs: 0,
      script: { deltas: ['one ', 'two'], failAfter: 1, failKind: 'unavailable' },
    });
    const seen: StreamEvent[] = [];
    await expect(async () => {
      for await (const event of provider.stream(request('x'))) seen.push(event);
    }).rejects.toMatchObject({ kind: 'unavailable' });
    expect(seen).toEqual([{ type: 'delta', text: 'one ' }]);
  });

  it('can refuse', async () => {
    const provider = createFakeProvider({ delayMs: 0, script: { deltas: [], finish: 'refused' } });
    const events = await collect(provider.stream(request('x')));
    expect(events.at(-1)).toMatchObject({ type: 'done', finish: 'refused' });
  });

  it('stops with an aborted error when the signal fires', async () => {
    const controller = new AbortController();
    const provider = createFakeProvider({ delayMs: 5 });
    const seen: StreamEvent[] = [];
    const error = await (async () => {
      try {
        for await (const event of provider.stream(request('hello', controller.signal))) {
          seen.push(event);
          controller.abort();
        }
      } catch (caught) {
        return caught;
      }
    })();
    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ kind: 'aborted' });
    expect(seen).toHaveLength(1);
  });

  it('generate joins the stream', async () => {
    const result = await createFakeProvider({ delayMs: 0 }).generate(request('hi'));
    expect(result).toMatchObject({ text: 'You said: hi', finish: 'stop' });
  });

  it('asks for scripted tool calls only when tools are offered', async () => {
    const call = { id: 'c1', name: 'search_models', args: { query: 'x' } };
    const provider = createFakeProvider({ delayMs: 0, script: { deltas: [], toolCalls: [call] } });
    const turns = [{ role: 'user' as const, text: 'hi' }];
    const types = async (tools?: { name: string; description: string; parameters: object }[]) => {
      const out: unknown[] = [];
      for await (const event of provider.stream({
        model: 'm',
        turns,
        maxOutputTokens: 10,
        ...(tools ? { tools: tools as never } : {}),
      }))
        out.push(event.type === 'tool_calls' ? event.calls : event.type);
      return out;
    };
    expect(await types([{ name: 'search_models', description: '', parameters: {} }])).toEqual([
      [call],
      'done',
    ]);
    expect(await types()).toEqual(['done']);
  });
});
