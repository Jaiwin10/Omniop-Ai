import { describe, expect, it } from 'vitest';
import { INTEGER_FIELDS, PRICE_FIELDS } from './fields';
import {
  planVerification,
  VERIFIED_LIMITS,
  VERIFIED_PRICES,
  VERIFIED_VALUES,
  type VerifiedValue,
  VerifiedValueSchema,
} from './verified';

const entry: VerifiedValue = {
  provider: 'deepseek',
  model: 'deepseek-flash',
  field: 'input_price',
  value: '0.3',
  evidenceUrl: 'https://api-docs.deepseek.com/quick_start/pricing',
  checkedAt: '2026-12-10',
  note: 'Peak price; off-peak is half.',
  sourcesSeen: [
    { sourceId: 'litellm', value: '0.3' },
    { sourceId: 'models-dev', value: '0.15' },
  ],
};
const now = new Date('2026-12-11T00:00:00Z');

describe('planVerification', () => {
  it('applies a checked value to the dispute it was checked against', () => {
    expect(planVerification(entry, [...entry.sourcesSeen].reverse(), now)).toBe('apply');
  });

  it('does nothing when there is no open dispute', () => {
    expect(planVerification(entry, null, now)).toBe('no_open_dispute');
  });

  it('leaves the dispute for a person when the sources moved since the check', () => {
    expect(
      planVerification(
        entry,
        [
          { sourceId: 'litellm', value: '0.35' },
          { sourceId: 'models-dev', value: '0.15' },
        ],
        now,
      ),
    ).toBe('sources_changed');
    expect(planVerification(entry, entry.sourcesSeen.slice(0, 1), now)).toBe('sources_changed');
  });

  it('stops applying a check older than 90 days, which needs re-checking', () => {
    expect(planVerification(entry, entry.sourcesSeen, new Date('2027-03-11T00:00:00Z'))).toBe(
      'too_old',
    );
    expect(planVerification(entry, entry.sourcesSeen, new Date('2027-03-09T00:00:00Z'))).toBe(
      'apply',
    );
  });
});

describe('the verified prices list', () => {
  it('has a valid, https-sourced, dated entry for each price at most once', () => {
    const keys = new Set<string>();
    for (const item of VERIFIED_PRICES) expect(PRICE_FIELDS).toContain(item.field);
    for (const item of VERIFIED_LIMITS) expect(INTEGER_FIELDS).toContain(item.field);
    expect(VERIFIED_VALUES).toEqual([...VERIFIED_PRICES, ...VERIFIED_LIMITS]);
    for (const item of VERIFIED_VALUES) {
      expect(VerifiedValueSchema.parse(item)).toEqual(item);
      const key = `${item.provider}/${item.model}/${item.field}`;
      expect(keys.has(key)).toBe(false);
      keys.add(key);
    }
    expect(VERIFIED_PRICES.length).toBeGreaterThan(0);
    expect(VERIFIED_LIMITS.length).toBeGreaterThan(0);
  });

  it('accepts token limits only as whole numbers', () => {
    const limit = { ...entry, field: 'max_output_tokens', value: '65536' };
    expect(VerifiedValueSchema.safeParse(limit).success).toBe(true);
    expect(VerifiedValueSchema.safeParse({ ...limit, value: '65536.5' }).success).toBe(false);
    expect(VerifiedValueSchema.safeParse({ ...entry, field: 'status' }).success).toBe(false);
  });

  it('refuses an entry without an https official page or with an unusable value', () => {
    expect(VerifiedValueSchema.safeParse({ ...entry, evidenceUrl: 'http://x.test' }).success).toBe(
      false,
    );
    expect(VerifiedValueSchema.safeParse({ ...entry, value: 'cheap' }).success).toBe(false);
    expect(VerifiedValueSchema.safeParse({ ...entry, checkedAt: '10/12/2026' }).success).toBe(
      false,
    );
  });
});
