import { describe, expect, it } from 'vitest';
import { ChosenModel } from './blueprint';
import { DEFAULT_ECONOMICS, EconomicsInputs } from './economics';

describe('EconomicsInputs', () => {
  it('defaults to nothing entered, so nothing is invented', () => {
    expect(EconomicsInputs.parse(DEFAULT_ECONOMICS)).toEqual({
      pricePerCustomer: '0',
      payingPercent: 100,
      paymentFeePercent: 0,
      paymentFeeFixed: '0',
      hostingMonthly: '0',
      otherMonthly: '0',
    });
  });

  it('rejects negative amounts, percentages above 100 and more than two decimals', () => {
    const bad = [
      { pricePerCustomer: '-1' },
      { payingPercent: 101 },
      { paymentFeePercent: 2.555 },
      { hostingMonthly: '1e3' },
    ];
    for (const b of bad) {
      expect(
        EconomicsInputs.safeParse({ ...DEFAULT_ECONOMICS, ...b }).success,
        JSON.stringify(b),
      ).toBe(false);
    }
  });
});

describe('ChosenModel', () => {
  it('still reads blueprints saved before cached prices were recorded', () => {
    const saved = {
      offeringId: '6f1c2d1e-0000-4000-8000-000000000001',
      providerId: 'acme',
      modelKey: 'm',
      displayName: 'M',
      inputPerM: '1',
      outputPerM: '2',
      stale: false,
    };
    expect(ChosenModel.parse(saved).cachedInputPerM).toBeUndefined();
  });
});
