import { createHash } from 'node:crypto';

export type FetchFailure = 'too_large' | 'not_json' | 'timeout' | 'network' | `http_${number}`;

export class SourceFetchError extends Error {
  readonly reason: FetchFailure;
  constructor(reason: FetchFailure) {
    super(reason);
    this.name = 'SourceFetchError';
    this.reason = reason;
  }
}

const DEFAULT_MAX_BYTES = 25 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * Downloads a source's JSON as untrusted data: a size cap counted while streaming, a timeout,
 * JSON only. Returns the parsed value and the SHA-256 of exactly the bytes received.
 */
export async function fetchSourceJson(
  url: string,
  options: { maxBytes?: number; timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<{ json: unknown; sha256: string }> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const fetchImpl = options.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(url, {
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
      headers: { accept: 'application/json' },
    });
  } catch (error) {
    throw new SourceFetchError((error as Error).name === 'TimeoutError' ? 'timeout' : 'network');
  }
  if (!response.ok) throw new SourceFetchError(`http_${response.status}`);

  const hash = createHash('sha256');
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    const reader = response.body?.getReader();
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new SourceFetchError('too_large');
      }
      hash.update(value);
      parts.push(value);
    }
  } catch (error) {
    if (error instanceof SourceFetchError) throw error;
    throw new SourceFetchError((error as Error).name === 'TimeoutError' ? 'timeout' : 'network');
  }
  try {
    return { json: JSON.parse(Buffer.concat(parts).toString('utf8')), sha256: hash.digest('hex') };
  } catch {
    throw new SourceFetchError('not_json');
  }
}
