import type { Choice, ModelFacts } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import { costImpact, detectChanges } from './index';

const now = new Date('2026-12-10T00:00:00.000Z');
const OFFERING = '6f1c2d1e-0000-4000-8000-000000000001';
const facts = (extra: Partial<ModelFacts> = {}): ModelFacts => ({
  offeringId: OFFERING,
  providerId: 'acme',
  modelKey: 'm',
  displayName: 'Model M',
  present: true,
  inputPerM: '1',
  outputPerM: '4',
  retirementDate: null,
  deprecated: false,
  ...extra,
});
const current = (f: ModelFacts | null) => new Map(f ? [[OFFERING, f]] : []);
const kinds = (after: ModelFacts | null) =>
  detectChanges([facts()], current(after), now).map((c) => [
    c.kind,
    c.field ?? null,
    c.before ?? null,
    c.after ?? null,
  ]);

describe('detectChanges', () => {
  it('reports nothing when nothing the option uses has changed', () => {
    expect(detectChanges([facts()], current(facts()), now)).toEqual([]);
    // The same price written differently is not a change.
    expect(detectChanges([facts()], current(facts({ inputPerM: '1.000' })), now)).toEqual([]);
  });

  it('reports price rises and drops per price', () => {
    expect(kinds(facts({ inputPerM: '1.5', outputPerM: '3' }))).toEqual([
      ['price_up', 'input', '1', '1.5'],
      ['price_down', 'output', '4', '3'],
    ]);
  });

  it('reports a price that can no longer be confirmed, not a guessed one', () => {
    expect(kinds(facts({ outputPerM: null }))).toEqual([
      ['price_unconfirmed', 'output', '4', null],
    ]);
  });

  it('reports retiring within 90 days, retired, and removed', () => {
    expect(kinds(facts({ retirementDate: '2027-02-01' }))).toEqual([
      ['retiring', null, null, '2027-02-01'],
    ]);
    expect(kinds(facts({ retirementDate: '2027-06-01' }))).toEqual([]);
    expect(kinds(facts({ retirementDate: '2026-12-01' }))).toEqual([
      ['retired', null, null, '2026-12-01'],
    ]);
    expect(kinds(facts({ deprecated: true }))).toEqual([['retired', null, null, null]]);
    expect(kinds(null)).toEqual([['removed', null, null, null]]);
    expect(kinds(facts({ present: false }))).toEqual([['removed', null, null, null]]);
  });

  it('gives each change a stable key, so a check never raises it twice', () => {
    const [a] = detectChanges([facts()], current(facts({ inputPerM: '1.5' })), now);
    const [b] = detectChanges([facts()], current(facts({ inputPerM: '1.5' })), now);
    const [c] = detectChanges([facts()], current(facts({ inputPerM: '1.6' })), now);
    expect(a?.key).toBe(b?.key);
    expect(a?.key).not.toBe(c?.key);
  });
});

const choice = (extra: Partial<Choice> = {}): Choice => ({
  componentId: 'summarization',
  capability: 'summarization',
  componentName: 'Summaries',
  verdict: 'ai_needed',
  kind: 'model',
  model: {
    offeringId: OFFERING,
    providerId: 'acme',
    modelKey: 'm',
    displayName: 'Model M',
    inputPerM: '1',
    outputPerM: '4',
    stale: false,
  },
  why: '',
  callsPerMonth: 10000,
  tokensInPerCall: 2000,
  tokensOutPerCall: 300,
  monthlyUsd: '32.000000000',
  ...extra,
});

describe('costImpact', () => {
  // 10,000 calls × 2,000 in at USD 1 = 20; × 300 out at USD 4 = 12. After: input USD 1.50 → 30 + 12.
  it('gives the exact monthly cost before and after, per part and in total', () => {
    const impact = costImpact([choice()], new Map([[OFFERING, facts({ inputPerM: '1.5' })]]));
    expect(impact).toEqual({
      beforeUsd: '32.000000000',
      afterUsd: '42.000000000',
      parts: [
        {
          componentId: 'summarization',
          componentName: 'Summaries',
          beforeUsd: '32.000000000',
          afterUsd: '42.000000000',
        },
      ],
    });
  });

  it('says the cost after cannot be estimated when a price is unconfirmed or the model is gone', () => {
    expect(
      costImpact([choice()], new Map([[OFFERING, facts({ outputPerM: null })]])).afterUsd,
    ).toBeNull();
    expect(costImpact([choice()], new Map()).afterUsd).toBeNull();
  });

  it('leaves conventional parts and gaps out', () => {
    const conventional = choice({
      componentId: 'payments',
      kind: 'conventional',
      model: null,
      monthlyUsd: null,
    });
    const impact = costImpact([choice(), conventional], new Map([[OFFERING, facts()]]));
    expect(impact.parts.map((p) => p.componentId)).toEqual(['summarization']);
    expect(impact.afterUsd).toBe('32.000000000');
  });
});
