const cents = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tiny = new Intl.NumberFormat('en', { maximumSignificantDigits: 2 });

/** A USD amount for people: cents normally, two significant digits below a cent (never "0.00"). */
export function formatUsd(usd: string): string {
  const value = Number(usd);
  if (value > 0 && value < 0.01) return `USD ${tiny.format(value)}`;
  return `USD ${cents.format(value)}`;
}
