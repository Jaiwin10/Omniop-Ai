import { describe, expect, it } from 'vitest';
import { costNano, fromNano, inputBound, toNano, worstCaseNano } from './money';

const cheap = { inputPerM: '0.10', outputPerM: '0.40' };
const usd = (nano: bigint) => fromNano(nano);

describe('money', () => {
  it('converts USD strings to nano-dollars and back, exactly', () => {
    expect(toNano('10')).toBe(10_000_000_000n);
    expect(toNano('0.000000400')).toBe(400n);
    expect(fromNano(10_000_000_000n)).toBe('10.000000000');
    expect(fromNano(1n)).toBe('0.000000001');
  });

  it('rounds sub-nano amounts up, never down', () => {
    expect(toNano('0.0000000001')).toBe(1n);
  });

  it('rejects anything that is not a plain decimal', () => {
    expect(() => toNano('1e-7')).toThrow(RangeError);
    expect(() => toNano('-1')).toThrow(RangeError);
  });

  it('prices usage per 1M tokens without floating point', () => {
    expect(
      usd(costNano(cheap, { inputTokens: 1000, outputTokens: 500, cachedInputTokens: 0 })),
    ).toBe('0.000300000');
    expect(usd(costNano(cheap, { inputTokens: 0, outputTokens: 1, cachedInputTokens: 0 }))).toBe(
      '0.000000400',
    );
    const at15 = { inputPerM: '0.15', outputPerM: '0' };
    expect(usd(costNano(at15, { inputTokens: 7, outputTokens: 0, cachedInputTokens: 0 }))).toBe(
      '0.000001050',
    );
    const tiny = { inputPerM: '0.0001', outputPerM: '0' };
    expect(usd(costNano(tiny, { inputTokens: 3, outputTokens: 0, cachedInputTokens: 0 }))).toBe(
      '0.000000001',
    );
  });

  it('prices cached input at the cached price and not again as input', () => {
    const usage = { inputTokens: 1000, outputTokens: 0, cachedInputTokens: 400 };
    expect(usd(costNano({ ...cheap, cachedInputPerM: '0.025' }, usage))).toBe('0.000070000');
    expect(usd(costNano(cheap, usage))).toBe('0.000100000');
  });

  it('bounds input by UTF-8 bytes plus 16 per message (a token is at least one byte)', () => {
    expect(inputBound(undefined, [{ role: 'user', text: 'é' }])).toBe(18);
    expect(inputBound('ab', [{ role: 'user', text: 'é' }])).toBe(36);
  });

  it('worst case is the input bound plus every allowed output token', () => {
    expect(usd(worstCaseNano(cheap, 48_000, 2048))).toBe('0.005619200');
  });
});
