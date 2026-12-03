import { kindForStatus, ProviderError } from './errors';

/** Any SDK failure in Omniop's terms. The SDK's message (which may echo request data) is dropped. */
export function translateError(error: unknown, signal?: AbortSignal): ProviderError {
  if (error instanceof ProviderError) return error;
  if (signal?.aborted) return new ProviderError('aborted');
  const status = (error as { status?: unknown })?.status;
  if (typeof status === 'number') return new ProviderError(kindForStatus(status));
  const name = (error as { name?: string })?.name;
  if (name === 'AbortError' || name === 'APIUserAbortError') return new ProviderError('aborted');
  if (name === 'APIConnectionTimeoutError') return new ProviderError('timeout');
  if (name === 'APIConnectionError') return new ProviderError('unavailable');
  return new ProviderError('unknown');
}
