import { date, numeric, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * Official daily reference rates (European Central Bank): how many units of a currency one euro
 * buys on a date. Public market facts with their source and retrieval time, never edited; used to
 * compare a person's budget in INR, EUR or GBP with option costs in USD.
 */
export const exchangeRates = pgTable(
  'exchange_rates',
  {
    currency: text('currency').notNull(),
    rateDate: date('rate_date').notNull(),
    perEur: numeric('per_eur', { precision: 18, scale: 6 }).notNull(),
    source: text('source').notNull(),
    retrievedAt: timestamp('retrieved_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.currency, table.rateDate] })],
);
