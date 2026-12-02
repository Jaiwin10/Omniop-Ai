import { describe, expect, it } from 'vitest';
import { normalizeDecimal, perTokenToPerMillion } from './decimal';

describe('perTokenToPerMillion', () => {
  it.each([
    [3e-7, '0.3'],
    [2.5e-6, '2.5'],
    [1.5e-7, '0.15'],
    [1.25e-7, '0.125'],
    ['0.000015', '15'],
    [0, '0'],
    [2e-6, '2'],
  ])('%s per token is $%s per million, exactly', (input, expected) => {
    expect(perTokenToPerMillion(input)).toBe(expected);
  });

  it('never produces float artefacts', () => {
    expect(perTokenToPerMillion(3e-7)).not.toContain('0000000');
  });

  it.each([-1e-6, Number.NaN, Number.POSITIVE_INFINITY, 'abc', ''])('rejects %s', (input) => {
    expect(() => perTokenToPerMillion(input)).toThrow(RangeError);
  });
});

describe('normalizeDecimal', () => {
  it('writes one spelling per value', () => {
    expect(normalizeDecimal(2)).toBe('2');
    expect(normalizeDecimal('2.500')).toBe('2.5');
    expect(normalizeDecimal(0.075)).toBe('0.075');
    expect(normalizeDecimal('1e3')).toBe('1000');
  });
});
