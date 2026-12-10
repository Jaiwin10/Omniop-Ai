import { describe, expect, it } from 'vitest';
import { apiBaseUrl } from './api-base';

describe('apiBaseUrl', () => {
  it('uses API_INTERNAL_URL when set', () => {
    expect(apiBaseUrl({ API_INTERNAL_URL: 'http://api.internal:4000' })).toBe(
      'http://api.internal:4000',
    );
  });

  it('builds the address from a private host name and port (Render private network)', () => {
    expect(apiBaseUrl({ API_INTERNAL_HOST: 'omniop-api-x1y2' })).toBe(
      'http://omniop-api-x1y2:4000',
    );
    expect(apiBaseUrl({ API_INTERNAL_HOST: 'omniop-api', API_INTERNAL_PORT: '10000' })).toBe(
      'http://omniop-api:10000',
    );
  });

  it('falls back to the local API for development', () => {
    expect(apiBaseUrl({})).toBe('http://127.0.0.1:4000');
  });
});
