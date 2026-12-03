import { describe, expect, it } from 'vitest';
import { formatUsd } from './money';

describe('formatUsd', () => {
  it('shows cents for ordinary amounts', () => {
    expect(formatUsd('10.000000000')).toBe('USD 10.00');
    expect(formatUsd('1234.5')).toBe('USD 1,234.50');
    expect(formatUsd('0')).toBe('USD 0.00');
  });

  it('keeps two significant digits below a cent, so tiny costs are not shown as zero', () => {
    expect(formatUsd('0.000300000')).toBe('USD 0.0003');
    expect(formatUsd('0.000012345')).toBe('USD 0.000012');
  });
});
