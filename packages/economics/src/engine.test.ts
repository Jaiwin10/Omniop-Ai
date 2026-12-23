import { BASE_SCENARIO, type BlueprintOption, DEFAULT_ECONOMICS } from '@omniop/contracts';
import { fromNano, toNano } from '@omniop/spend/money';
import { describe, expect, it } from 'vitest';
import { economicsFor, SCALES } from './engine';

// Hand-computed golden values. One model choice: 2,000 tokens in and 300 out per call, priced at
// USD 1 in / USD 4 out / USD 0.25 cached per million; 10 uses per person per month.
// 100 people = 1,000 calls = 2,000,000 in + 300,000 out = USD 2.00 + USD 1.20 = USD 3.20.
const usd = (amount: string) => fromNano(toNano(amount));

const choice = (cached?: string): BlueprintOption['choices'][number] => ({
  componentId: 'summarization',
  capability: 'summarization',
  componentName: 'Summaries',
  verdict: 'ai_needed',
  kind: 'model',
  model: {
    offeringId: '6f1c2d1e-0000-4000-8000-000000000001',
    providerId: 'acme',
    modelKey: 'm',
    displayName: 'Model M',
    inputPerM: '1',
    outputPerM: '4',
    ...(cached ? { cachedInputPerM: cached } : {}),
    stale: false,
  },
  why: '',
  callsPerMonth: 10000,
  tokensInPerCall: 2000,
  tokensOutPerCall: 300,
  monthlyUsd: '32.000000000',
});
const gap: BlueprintOption['choices'][number] = {
  ...choice(),
  componentId: 'speech',
  componentName: 'Spoken replies',
  kind: 'gap',
  model: null,
  monthlyUsd: null,
};
const option = (choices = [choice('0.25')]): BlueprintOption => ({
  profiles: ['cheapest'],
  title: 'Cheapest working',
  criterion: '',
  choices,
  monthlyUsd: '0.000000000',
  rangeUsd: { low: '0.000000000', high: '0.000000000' },
  notes: [],
  graph: { nodes: [], edges: [] },
});
const business = {
  pricePerCustomer: '10',
  payingPercent: 10,
  paymentFeePercent: 2.9,
  paymentFeeFixed: '0.30',
  hostingMonthly: '50',
  otherMonthly: '20',
};
const run = (o = option(), inputs = DEFAULT_ECONOMICS, scenario = BASE_SCENARIO) =>
  economicsFor({ option: o, inputs, scenario, usesPerPerson: 10 });

describe('economicsFor', () => {
  it('scales AI cost with people at 100, 1,000, 10,000 and 100,000', () => {
    expect(SCALES).toEqual([100, 1000, 10000, 100000]);
    expect(run().rows.map((r) => r.ai)).toEqual(['3.2', '32', '320', '3200'].map(usd));
  });

  it('applies twice the usage, an AI price change and cache reuse exactly', () => {
    const at100 = (scenario: Partial<typeof BASE_SCENARIO>, o = option()) =>
      run(o, DEFAULT_ECONOMICS, { ...BASE_SCENARIO, ...scenario }).rows[0]?.ai;
    expect(at100({ usageMultiplier: 2 })).toBe(usd('6.4'));
    expect(at100({ aiPriceChangePercent: 30 })).toBe(usd('4.16'));
    // Half the input from cache: 1,000,000 × 1 + 1,000,000 × 0.25 per million, plus 1.20 out.
    expect(at100({ cacheReusePercent: 50 })).toBe(usd('2.45'));
  });

  it('saves nothing from cache reuse when no cached price is listed, and says so', () => {
    const result = run(option([choice()]), DEFAULT_ECONOMICS, {
      ...BASE_SCENARIO,
      cacheReusePercent: 50,
    });
    expect(result.rows[0]?.ai).toBe(usd('3.2'));
    expect(result.notes).toContain(
      'Model M has no cached price listed, so cache reuse saves nothing on it.',
    );
  });

  it('adds payment fees per paying customer and fixed costs once', () => {
    const [r100, r1000] = run(option(), business).rows;
    // 10 paying of 100: revenue 100; fees 2.9 % of 100 + 10 × 0.30 = 5.90; fixed 70; AI 3.20.
    expect(r100).toEqual({
      people: 100,
      payingCustomers: 10,
      ai: usd('3.2'),
      other: usd('70'),
      fees: usd('5.9'),
      total: usd('79.1'),
      perPerson: usd('0.791'),
      revenue: usd('100'),
      margin: usd('20.9'),
    });
    expect(r1000?.margin).toBe(usd('839'));
  });

  it('finds the exact break-even number of people', () => {
    // 79 people: 7 pay (revenue 70) and fixed costs alone are 70; 80 people: 8 pay, margin 2.72.
    expect(run(option(), business).breakEven).toBe(80);
  });

  it('a free product has a negative margin and no break-even', () => {
    const result = run(option(), { ...business, pricePerCustomer: '0' });
    expect(result.rows[0]?.margin).toBe(`-${usd('73.2')}`);
    expect(result.breakEven).toBeNull();
  });

  it('a price below the cost of serving each customer never breaks even', () => {
    expect(run(option(), { ...business, pricePerCustomer: '0.50' }).breakEven).toBeNull();
  });

  it('leaves parts without a priced option out of the totals and says how many', () => {
    const result = run(option([choice('0.25'), gap]));
    expect(result.rows[0]?.ai).toBe(usd('3.2'));
    expect(result.notes).toContain('1 part has no priced option and is not included.');
  });

  it('works in the currency of the figures, converting only the AI cost', () => {
    const rupees = { ...business, currency: 'INR' as const, pricePerCustomer: '500' };
    const at = (perUsd?: string) =>
      economicsFor({
        option: option(),
        inputs: rupees,
        scenario: BASE_SCENARIO,
        usesPerPerson: 10,
        ...(perUsd ? { perUsd } : {}),
      });
    // 100 people: AI USD 3.20 × 92.5 = INR 296; the price, fees and hosting are rupees already.
    expect(at('92.5').rows[0]).toMatchObject({
      ai: usd('296'),
      other: usd('70'),
      fees: usd('148'),
      revenue: usd('5000'),
      margin: usd('4486'),
    });
    expect(() => at()).toThrow(/need a rate/);
  });

  it('ignores a rate for figures in dollars', () => {
    const result = economicsFor({
      option: option(),
      inputs: business,
      scenario: BASE_SCENARIO,
      usesPerPerson: 10,
      perUsd: '92.5',
    });
    expect(result.rows[0]?.ai).toBe(usd('3.2'));
  });
});
