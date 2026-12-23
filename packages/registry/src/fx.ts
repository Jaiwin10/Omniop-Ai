import { type Database, exchangeRates } from '@omniop/db';
import { desc, eq, sql } from 'drizzle-orm';

/** The official source: the European Central Bank's daily euro reference rates (free, no key). */
export const ECB_DAILY_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
export const ECB_SOURCE = 'European Central Bank euro reference rates';

/** Budgets people can give (see the project brief); rates are kept only for these. */
export const BUDGET_CURRENCIES = ['USD', 'EUR', 'GBP', 'INR'] as const;

export interface DailyRates {
  /** The date the ECB set the rates (not the day we fetched them). */
  date: string;
  /** Units of each currency one euro buys, as decimal strings; EUR is always '1'. */
  perEur: Record<string, string>;
}

export interface Rates extends DailyRates {
  source: string;
}

export interface BudgetInUsd {
  amount: number;
  currency: string;
  /** The budget in US dollars, 2 decimals. */
  usd: string;
  /** Plain words, e.g. "1 USD = 92.43 INR"; null for a USD budget. */
  rate: string | null;
  rateDate: string | null;
  source: string | null;
}

const RATE = /^\d+(\.\d+)?$/;

/**
 * Reads the ECB daily file as untrusted data: one date, and a positive rate per currency.
 * Anything else (a maintenance page, no rates, a zero) gives null, never a guess.
 */
export function parseEcbDaily(xml: string): DailyRates | null {
  const date = /<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1];
  if (!date) return null;
  const perEur: Record<string, string> = { EUR: '1' };
  let found = 0;
  for (const m of xml.matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([^'"]+)['"]/g)) {
    const [, currency, rate] = m;
    if (!currency || !rate || !RATE.test(rate) || Number(rate) <= 0) return null;
    perEur[currency] = rate;
    found += 1;
  }
  return found > 0 ? { date, perEur } : null;
}

/**
 * Converts a budget to USD through the euro, with the rate and its date in words.
 * Null when the rate is unknown: the caller then says nothing about fit rather than guess.
 */
export function budgetInUsd(
  budget: { amount: number; currency: string },
  rates: Rates | null,
): BudgetInUsd | null {
  if (budget.currency === 'USD') {
    return { ...budget, usd: budget.amount.toFixed(2), rate: null, rateDate: null, source: null };
  }
  const usd = Number(rates?.perEur.USD);
  const local = Number(rates?.perEur[budget.currency]);
  if (!rates || !(usd > 0) || !(local > 0)) return null;
  return {
    ...budget,
    usd: ((budget.amount * usd) / local).toFixed(2),
    rate: `1 USD = ${(local / usd).toFixed(2)} ${budget.currency}`,
    rateDate: rates.date,
    source: rates.source,
  };
}

/**
 * How much of each budget currency one US dollar buys, to 6 decimals. Currencies without a rate
 * are left out; null when there is no dollar rate to go through.
 */
export function ratesPerUsd(rates: Rates | null): Record<string, string> | null {
  const usd = Number(rates?.perEur.USD);
  if (!rates || !(usd > 0)) return null;
  return Object.fromEntries(
    BUDGET_CURRENCIES.flatMap((currency) => {
      const local = Number(rates.perEur[currency]);
      return local > 0
        ? [[currency, currency === 'USD' ? '1' : (local / usd).toFixed(6)] as const]
        : [];
    }),
  );
}

/** Downloads today's ECB file: 1 MB cap, 20 s timeout; null on any failure. */
export async function fetchEcbDaily(fetchImpl: typeof fetch = fetch): Promise<DailyRates | null> {
  try {
    const response = await fetchImpl(ECB_DAILY_URL, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) return null;
    const text = await response.text();
    return text.length > 1_000_000 ? null : parseEcbDaily(text);
  } catch {
    return null;
  }
}

/** Saves one day's rates for the budget currencies; a day already saved is left as it was. */
export async function saveRates(db: Database, rates: DailyRates, now: Date): Promise<number> {
  const rows = BUDGET_CURRENCIES.filter((c) => rates.perEur[c]).map((currency) => ({
    currency,
    rateDate: rates.date,
    perEur: rates.perEur[currency] ?? '',
    source: ECB_SOURCE,
    retrievedAt: now,
  }));
  if (rows.length === 0) return 0;
  const saved = await db.insert(exchangeRates).values(rows).onConflictDoNothing().returning();
  return saved.length;
}

/** The newest saved day's rates, or null when none were ever saved. */
export async function latestRates(db: Database): Promise<Rates | null> {
  const [newest] = await db
    .select({ date: exchangeRates.rateDate })
    .from(exchangeRates)
    .orderBy(desc(exchangeRates.rateDate))
    .limit(1);
  if (!newest) return null;
  const rows = await db
    .select()
    .from(exchangeRates)
    .where(eq(exchangeRates.rateDate, sql`${newest.date}`));
  const perEur: Record<string, string> = {};
  for (const row of rows) perEur[row.currency] = String(Number(row.perEur));
  return { date: newest.date, perEur, source: rows[0]?.source ?? ECB_SOURCE };
}

/** Fetches and saves today's rates; never throws (rates are helpful, not essential). */
export async function refreshRates(
  db: Database,
  now: Date,
  fetchImpl?: typeof fetch,
): Promise<{ status: 'saved' | 'failed'; date?: string }> {
  const rates = await fetchEcbDaily(fetchImpl);
  if (!rates) return { status: 'failed' };
  await saveRates(db, rates, now);
  return { status: 'saved', date: rates.date };
}
