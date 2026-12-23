import { describe, expect, it } from 'vitest';
import { usageCost } from './usage';

describe('usageCost', () => {
  const use = { people: 1000, usesPerPerson: 20, tokensIn: 1500, tokensOut: 400 };

  it('is exact: 20,000 uses of 1,500 tokens in and 400 out', () => {
    // 30M in × 0.30 + 8M out × 2.50 = 9 + 20.
    expect(usageCost({ ...use, inputPerM: '0.30', outputPerM: '2.50' })).toEqual({
      monthlyUsd: '29.000000000',
      perUseUsd: '0.001450000',
    });
  });

  it('rounds up, never to nothing, and is free only when the price is', () => {
    const one = { people: 1, usesPerPerson: 1, tokensIn: 1, tokensOut: 0 };
    expect(usageCost({ ...one, inputPerM: '0.0001', outputPerM: '0' }).monthlyUsd).toBe(
      '0.000000001',
    );
    expect(usageCost({ ...use, inputPerM: '0', outputPerM: '0' }).monthlyUsd).toBe('0.000000000');
  });
});
