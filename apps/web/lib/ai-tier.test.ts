import { describe, expect, it } from 'vitest';
import { aiProviderTier } from './ai-tier';

describe('aiProviderTier', () => {
  it('is paid unless the free tier is named, so a missing setting never hides the notice wrongly', () => {
    expect(aiProviderTier({})).toBe('paid');
    expect(aiProviderTier({ AI_PROVIDER_TIER: 'paid' })).toBe('paid');
    expect(aiProviderTier({ AI_PROVIDER_TIER: 'free' })).toBe('free');
    expect(aiProviderTier({ AI_PROVIDER_TIER: ' FREE ' })).toBe('free');
  });
});
