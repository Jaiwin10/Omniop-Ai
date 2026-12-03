import type { ResolvedValue } from '@omniop/registry';
import { describe, expect, it } from 'vitest';
import { priceFromFields } from './pricing';

const field = (
  status: ResolvedValue['status'],
  value: string | null,
  sources: string[] = value ? [value] : [],
): ResolvedValue => ({
  value,
  status,
  stale: false,
  sources: sources.map((v, i) => ({
    sourceId: `s${i}`,
    value: v,
    firstSeenAt: '2026-12-01T00:00:00.000Z',
    lastConfirmedAt: '2026-12-01T00:00:00.000Z',
  })),
});

describe('priceFromFields', () => {
  it('uses agreed values', () => {
    expect(
      priceFromFields({
        input_price: field('agreed', '0.3', ['0.3', '0.3']),
        output_price: field('agreed', '2.5', ['2.5', '2.5']),
      }),
    ).toEqual({ inputPerM: '0.3', outputPerM: '2.5', basis: 'agreed' });
  });

  it('takes the highest source value of a disputed price', () => {
    expect(
      priceFromFields({
        input_price: field('disputed', null, ['0.75', '1.25']),
        output_price: field('disputed', null, ['3.75', '10']),
        cache_read_price: field('single-source', '0.31'),
      }),
    ).toEqual({
      inputPerM: '1.25',
      outputPerM: '10',
      cachedInputPerM: '0.31',
      basis: 'disputed-max',
    });
  });

  it('reports the weakest basis across the prices it used', () => {
    expect(
      priceFromFields({
        input_price: field('verified', '0.3'),
        output_price: field('single-source', '2.5'),
      })?.basis,
    ).toBe('single-source');
  });

  it('is unpriced without an input or an output price', () => {
    expect(priceFromFields({ input_price: field('agreed', '0.3') })).toBeNull();
    expect(priceFromFields({})).toBeNull();
  });
});
