import { type ExchangeRates, ExchangeRatesView } from '@omniop/contracts';
import type { Database } from '@omniop/db';
import { latestRates, ratesPerUsd } from '@omniop/registry';
import type { App } from '../../app';

/** The newest stored official rates, as units of each currency per US dollar; null when none. */
export async function currentRates(db: Database): Promise<ExchangeRates | null> {
  const rates = await latestRates(db);
  const perUsd = ratesPerUsd(rates);
  return rates && perUsd ? { date: rates.date, source: rates.source, perUsd } : null;
}

/** Public market facts: no account needed, nothing about anyone in the answer. */
export function registerRateRoutes(app: App, deps: { db: Database }): void {
  app.get('/v1/exchange-rates', { schema: { response: { 200: ExchangeRatesView } } }, async () => ({
    rates: await currentRates(deps.db),
  }));
}
