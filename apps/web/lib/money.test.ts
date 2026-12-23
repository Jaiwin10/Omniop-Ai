import { describe, expect, it } from 'vitest';
import { currencyOfLocale, formatAbout, formatIn, formatUsd } from './money';

describe('formatAbout', () => {
  it('claims no more precision than a forecast has', () => {
    const rates = { asOf: '2026-12-22', source: 'ECB', perUsd: { INR: '92.79' } } as never;
    expect(formatAbout('1234.56', 'USD', null)).toBe('USD 1,230');
    expect(formatAbout(12.345, 'USD', null)).toBe('USD 12.35');
    expect(formatAbout('159.78', 'INR', rates)).toBe('INR 14,800');
    // Without a rate it stays in dollars.
    expect(formatAbout('159.78', 'INR', null)).toBe('USD 160');
  });
});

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

describe('formatIn', () => {
  const rates = { date: '2026-12-11', source: 'ECB', perUsd: { USD: '1', INR: '92.425139' } };

  it('converts at the official rate', () => {
    expect(formatIn('7.840000000', 'INR', rates)).toBe('INR 724.61');
    expect(formatIn('7.840000000', 'USD', rates)).toBe('USD 7.84');
  });

  it('stays in dollars rather than guess when a rate is not known', () => {
    expect(formatIn('7.84', 'GBP', rates)).toBe('USD 7.84');
    expect(formatIn('7.84', 'INR', null)).toBe('USD 7.84');
  });
});

describe('currencyOfLocale', () => {
  it('knows the regions whose currency has a rate, and guesses for no other', () => {
    expect(currencyOfLocale('en-IN')).toBe('INR');
    expect(currencyOfLocale('de-DE')).toBe('EUR');
    expect(currencyOfLocale('en-GB')).toBe('GBP');
    for (const other of ['ja-JP', 'en', 'not a locale', undefined]) {
      expect(currencyOfLocale(other)).toBeNull();
    }
  });
});
