import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fetchSourceJson, SourceFetchError } from './fetch';

const respond =
  (body: string, init: ResponseInit = {}) =>
  async () =>
    new Response(body, init);
const reason = async (promise: Promise<unknown>) =>
  promise.then(
    () => 'resolved',
    (error: unknown) => (error instanceof SourceFetchError ? error.reason : 'other'),
  );

describe('fetchSourceJson', () => {
  it('returns the parsed JSON and the SHA-256 of exactly what was fetched', async () => {
    const body = '{"a":1}';
    const result = await fetchSourceJson('https://example.test/x.json', {
      fetchImpl: respond(body, { status: 200 }),
    });
    expect(result.json).toEqual({ a: 1 });
    expect(result.sha256).toBe(createHash('sha256').update(body).digest('hex'));
  });

  it('refuses a body larger than the cap', async () => {
    const result = fetchSourceJson('https://example.test/x.json', {
      maxBytes: 10,
      fetchImpl: respond('{"a":"0123456789"}', { status: 200 }),
    });
    expect(await reason(result)).toBe('too_large');
  });

  it('refuses a page that is not JSON', async () => {
    const result = fetchSourceJson('https://example.test/x.json', {
      fetchImpl: respond('<html>Blocked</html>', { status: 200 }),
    });
    expect(await reason(result)).toBe('not_json');
  });

  it('reports an HTTP failure by its status', async () => {
    const result = fetchSourceJson('https://example.test/x.json', {
      fetchImpl: respond('nope', { status: 503 }),
    });
    expect(await reason(result)).toBe('http_503');
  });
});
