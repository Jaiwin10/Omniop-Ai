import type { ProjectBrief } from '@omniop/contracts';
import type { Rates } from '@omniop/registry';
import { describe, expect, it } from 'vitest';
import { budgetFit, budgetOf } from './budget';

const rates: Rates = {
  date: '2026-12-11',
  source: 'European Central Bank euro reference rates',
  perEur: { EUR: '1', USD: '1.082', INR: '100.004' },
};
const brief = (budget: unknown) => ({ ...(budget ? { budget } : {}) }) as unknown as ProjectBrief;
const range = (low: string, high: string) => ({ rangeUsd: { low, high } });

describe('budget on the options', () => {
  it('converts an answered rupee budget with the dated official rate', () => {
    expect(
      budgetOf(brief({ value: { amount: 1500, currency: 'INR' }, origin: 'answered' }), rates),
    ).toMatchObject({ usd: '16.23', rate: '1 USD = 92.43 INR', rateDate: '2026-12-11' });
  });

  it('says nothing for no budget, an assumed budget, or a currency without a rate', () => {
    expect(budgetOf(brief(undefined), rates)).toBeUndefined();
    expect(
      budgetOf(brief({ value: { amount: 10, currency: 'USD' }, origin: 'assumed' }), rates),
    ).toBeUndefined();
    expect(
      budgetOf(brief({ value: { amount: 1500, currency: 'INR' }, origin: 'stated' }), null),
    ).toBeUndefined();
  });

  it('places each option: within, may go over, or over', () => {
    expect(budgetFit(range('1.840000000', '7.360000000'), '16.23')).toBe('within');
    expect(budgetFit(range('8.000000000', '32.000000000'), '16.23')).toBe('may_exceed');
    expect(budgetFit(range('560.000000000', '2240.000000000'), '16.23')).toBe('over');
    expect(budgetFit(range('1.000000000', '16.230000000'), '16.23')).toBe('within');
  });
});
