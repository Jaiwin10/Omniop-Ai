import { describe, expect, it } from 'vitest';
import { valuesDisagree } from './disputes';

const values = (...pairs: [string, string][]) =>
  pairs.map(([sourceId, value]) => ({ sourceId, value }));

describe('valuesDisagree', () => {
  it('tolerates price differences up to 0.5 %', () => {
    expect(valuesDisagree('input_price', values(['a', '0.15'], ['b', '0.1504']))).toBe(false);
    expect(valuesDisagree('input_price', values(['a', '0.15'], ['b', '0.3']))).toBe(true);
    expect(valuesDisagree('input_price', values(['a', '0'], ['b', '0.01']))).toBe(true);
  });

  it('tolerates rounding in counts the same way, and any difference in text', () => {
    expect(valuesDisagree('context_window', values(['a', '1048576'], ['b', '1000000']))).toBe(true);
    expect(valuesDisagree('context_window', values(['a', '1048576'], ['b', '1048573']))).toBe(
      false,
    );
    expect(valuesDisagree('status', values(['a', 'deprecated'], ['b', 'active']))).toBe(true);
    expect(valuesDisagree('status', values(['a', 'deprecated'], ['b', 'deprecated']))).toBe(false);
  });

  it('needs two sources to disagree', () => {
    expect(valuesDisagree('input_price', values(['a', '1']))).toBe(false);
  });
});
