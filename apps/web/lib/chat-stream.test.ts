import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseEvents, startStream } from './chat-stream';

const encoder = new TextEncoder();
function streamOf(chunks: string[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect<T>(items: AsyncIterable<T>) {
  const out: T[] = [];
  for await (const item of items) out.push(item);
  return out;
}

afterEach(() => vi.unstubAllGlobals());

describe('chat stream', () => {
  it('parses events, even when a chunk splits one in the middle', async () => {
    const events = await collect(
      parseEvents(
        streamOf([
          'event: start\ndata: {"assistantMessageId":"a"}\n\nevent: del',
          'ta\ndata: {"text":"Hel',
          'lo"}\n\nevent: done\ndata: {"message":null}\n\n',
        ]),
      ),
    );
    expect(events).toEqual([
      { event: 'start', data: { assistantMessageId: 'a' } },
      { event: 'delta', data: { text: 'Hello' } },
      { event: 'done', data: { message: null } },
    ]);
  });

  it('returns a refusal as an error code instead of a stream', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: { code: 'ai_budget_reached', message: 'x', requestId: 'r' } }),
            { status: 429, headers: { 'content-type': 'application/json' } },
          ),
      ),
    );
    const result = await startStream('/v1/chat/conversations/c/messages', { text: 'hi' });
    expect(result).toEqual({ ok: false, status: 429, code: 'ai_budget_reached' });
  });

  it('posts JSON to the same-site API and hands back the event stream', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(streamOf(['event: done\ndata: {"message":null}\n\n']), {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const result = await startStream('/v1/chat/messages/m/regenerate', {});
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/chat/messages/m/regenerate',
      expect.objectContaining({ method: 'POST', credentials: 'same-origin' }),
    );
    if (!result.ok) throw new Error('expected a stream');
    expect(await collect(result.events)).toEqual([{ event: 'done', data: { message: null } }]);
  });
});
