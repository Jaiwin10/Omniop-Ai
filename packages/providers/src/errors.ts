import type { Usage } from './types';

export type ProviderErrorKind =
  | 'rate_limited'
  | 'unavailable'
  | 'invalid_request'
  | 'auth'
  | 'timeout'
  | 'aborted'
  | 'unknown';

/** A provider failure in Omniop's terms. Its message never contains prompts or replies. */
export class ProviderError extends Error {
  constructor(
    readonly kind: ProviderErrorKind,
    readonly usage: Usage | null = null,
  ) {
    super(`model provider error: ${kind}`);
    this.name = 'ProviderError';
  }
}

export function kindForStatus(status: number): ProviderErrorKind {
  if (status === 429) return 'rate_limited';
  if (status === 401 || status === 403) return 'auth';
  if (status === 408 || status === 504) return 'timeout';
  if (status >= 500) return 'unavailable';
  if (status >= 400) return 'invalid_request';
  return 'unknown';
}
