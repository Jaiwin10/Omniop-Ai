import type { ExchangeRates } from '@omniop/contracts';

const cents = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tiny = new Intl.NumberFormat('en', { maximumSignificantDigits: 2 });

export type Currency = keyof ExchangeRates['perUsd'];
/** The currencies Omniop keeps official rates for, and how people know them. */
export const CURRENCY_NAMES: Record<Currency, string> = {
  USD: 'US dollars (USD)',
  INR: 'Indian rupees (INR)',
  EUR: 'Euros (EUR)',
  GBP: 'British pounds (GBP)',
};

/** An amount for people: cents normally, two significant digits below a cent (never "0.00"). */
export function formatMoney(amount: string, currency: string): string {
  const value = Number(amount);
  if (value > 0 && value < 0.01) return `${currency} ${tiny.format(value)}`;
  return `${currency} ${cents.format(value)}`;
}

export const formatUsd = (usd: string): string => formatMoney(usd, 'USD');

/** A US dollar price in another currency, or in dollars when its rate is not known. */
export function formatIn(usd: string, currency: Currency, rates: ExchangeRates | null): string {
  const rate = rates?.perUsd[currency];
  if (currency === 'USD' || !rate) return formatUsd(usd);
  return formatMoney(String(Number(usd) * Number(rate)), currency);
}

const whole = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });

/**
 * A simulated amount: three significant digits from 100 up, because "INR 14,826.41" would claim a
 * precision no forecast has. Smaller amounts read as usual.
 */
export function formatAbout(
  usd: string | number,
  currency: Currency,
  rates: ExchangeRates | null,
): string {
  const rate = currency === 'USD' ? 1 : Number(rates?.perUsd[currency] ?? 0);
  const amount = Number(usd) * (rate || 1);
  const shown = rate ? currency : 'USD';
  if (amount < 100) return formatMoney(String(amount), shown);
  return `${shown} ${whole.format(Number(amount.toPrecision(3)))}`;
}

const EURO_REGIONS = new Set(
  'AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' '),
);

/** The currency of the region a browser is set to ("en-IN" → INR), or null when not one we keep. */
export function currencyOfLocale(locale: string | undefined): Currency | null {
  let region: string | undefined;
  try {
    region = locale ? new Intl.Locale(locale).region : undefined;
  } catch {
    return null;
  }
  if (region === 'IN') return 'INR';
  if (region === 'GB') return 'GBP';
  if (region === 'US') return 'USD';
  return region && EURO_REGIONS.has(region) ? 'EUR' : null;
}
