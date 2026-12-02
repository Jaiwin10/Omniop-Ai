export type ChatEvent = { event: string; data: Record<string, unknown> };

/** Server-sent events from a response body, robust to events split across chunks. */
export async function* parseEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const event = /^event: (.*)$/m.exec(block)?.[1];
        const data = /^data: (.*)$/m.exec(block)?.[1];
        if (event && data) {
          try {
            yield { event, data: JSON.parse(data) as Record<string, unknown> };
          } catch {
            // A malformed event is skipped, never shown.
          }
        }
        boundary = buffer.indexOf('\n\n');
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export type StreamStart =
  | { ok: true; events: AsyncGenerator<ChatEvent> }
  | { ok: false; status: number; code: string };

/**
 * Starts a streaming chat request through the same-site /api proxy. Refusals (budget, pause,
 * quota) come back as JSON before any stream opens; they are returned as an error code.
 */
export async function startStream(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<StreamStart> {
  try {
    const response = await fetch(`/api${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !type.startsWith('text/event-stream') || !response.body) {
      const json = (await response.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      return {
        ok: false,
        status: response.status,
        code: json?.error?.code ?? `http_${response.status}`,
      };
    }
    return { ok: true, events: parseEvents(response.body) };
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') {
      return { ok: false, status: 0, code: 'aborted' };
    }
    return { ok: false, status: 0, code: 'network_error' };
  }
}
