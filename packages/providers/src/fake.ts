import { collectStream } from './collect';
import { ProviderError, type ProviderErrorKind } from './errors';
import type { Finish, GenerateRequest, ModelProvider, StreamEvent, ToolCall } from './types';

export type FakeScript = {
  deltas?: string[];
  finish?: Finish;
  /** Throw after this many deltas. */
  failAfter?: number;
  failKind?: ProviderErrorKind;
  /** Ask for these tool calls after the deltas (only when the request offers tools). */
  toolCalls?: ToolCall[];
};

const bytes = (text: string) => Buffer.byteLength(text, 'utf8');

function thirds(text: string): string[] {
  const size = Math.ceil(text.length / 3);
  return [text.slice(0, size), text.slice(size, size * 2), text.slice(size * 2)];
}

/**
 * A scripted provider for development and tests (never production): it echoes the last user
 * turn, or follows a script, and reports usage as UTF-8 byte counts.
 */
export function createFakeProvider(
  options: {
    delayMs?: number;
    script?: FakeScript | ((request: GenerateRequest) => FakeScript);
  } = {},
): ModelProvider {
  const delayMs = options.delayMs ?? 20;
  const wait = (signal?: AbortSignal) =>
    new Promise<void>((resolve) => {
      if (delayMs === 0 || signal?.aborted) return resolve();
      const timer = setTimeout(resolve, delayMs);
      signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        resolve();
      });
    });

  async function* stream(request: GenerateRequest): AsyncGenerator<StreamEvent> {
    const script =
      typeof options.script === 'function' ? options.script(request) : (options.script ?? {});
    const lastUser = request.turns.filter((turn) => turn.role === 'user').at(-1)?.text ?? '';
    const deltas = script.deltas ?? thirds(`You said: ${lastUser}`);
    let sent = 0;
    for (const text of deltas) {
      if (script.failAfter !== undefined && sent >= script.failAfter) {
        throw new ProviderError(script.failKind ?? 'unavailable');
      }
      await wait(request.signal);
      if (request.signal?.aborted) throw new ProviderError('aborted');
      yield { type: 'delta', text };
      sent += 1;
      if (request.signal?.aborted) throw new ProviderError('aborted');
    }
    if (script.toolCalls?.length && request.tools?.length) {
      yield { type: 'tool_calls', calls: script.toolCalls };
    }
    const input =
      request.turns.reduce((sum, turn) => sum + bytes(turn.text), 0) +
      (request.system ? bytes(request.system) : 0);
    yield {
      type: 'done',
      finish: script.finish ?? 'stop',
      usage: { inputTokens: input, outputTokens: bytes(deltas.join('')), cachedInputTokens: 0 },
    };
  }

  const provider: ModelProvider = {
    id: 'fake',
    stream,
    generate: (request) => collectStream(provider, request),
    health: async () => true,
  };
  return provider;
}
