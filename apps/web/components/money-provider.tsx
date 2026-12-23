'use client';

import { type ExchangeRates, ExchangeRatesView } from '@omniop/contracts';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { en } from '../lib/i18n/en';
import {
  CURRENCY_NAMES,
  type Currency,
  currencyOfLocale,
  formatAbout,
  formatIn,
  formatUsd,
} from '../lib/money';

const KEY = 'omniop.currency';
const isCurrency = (value: unknown): value is Currency =>
  typeof value === 'string' && value in CURRENCY_NAMES;

type Money = {
  /** The currency prices are shown in. */
  currency: Currency;
  rates: ExchangeRates | null;
  /** A US dollar amount in that currency. */
  show: (usd: string) => string;
  /** The same for a simulated amount, rounded to what a forecast can claim. */
  about: (usd: string | number) => string;
  choose: (currency: Currency) => void;
};

const MoneyContext = createContext<Money>({
  currency: 'USD',
  rates: null,
  show: formatUsd,
  about: (usd) => formatAbout(usd, 'USD', null),
  choose: () => {},
});

/** Prices as this person wants to read them. Dollars until told otherwise. */
export const useMoney = () => useContext(MoneyContext);

/**
 * Shows US dollar prices in one currency across a page: the one chosen here before, else the
 * budget's, else the browser's region. Without a known official rate everything stays in dollars.
 */
export function MoneyProvider({
  budget,
  children,
}: {
  /** The currency of the person's own budget, when they gave one. */
  budget?: string | undefined;
  children: ReactNode;
}) {
  const [rates, setRates] = useState<ExchangeRates | null>(null);
  const [chosen, setChosen] = useState<Currency | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (isCurrency(saved)) setChosen(saved);
    } catch {
      // Storage is blocked: the choice lasts for this page only.
    }
    void apiRequest('/v1/exchange-rates', {}, ExchangeRatesView).then(
      (result) => result.ok && setRates(result.data.rates),
    );
  }, []);

  const choose = useCallback((currency: Currency) => {
    setChosen(currency);
    try {
      localStorage.setItem(KEY, currency);
    } catch {
      // As above.
    }
  }, []);

  const wanted =
    chosen ??
    (isCurrency(budget) ? budget : null) ??
    (rates ? currencyOfLocale(navigator.language) : null) ??
    'USD';
  const currency = rates?.perUsd[wanted] ? wanted : 'USD';
  return (
    <MoneyContext.Provider
      value={{
        currency,
        rates,
        choose,
        show: (usd) => formatIn(usd, currency, rates),
        about: (usd) => formatAbout(usd, currency, rates),
      }}
    >
      {children}
    </MoneyContext.Provider>
  );
}

const day = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Where a converted figure comes from: the rate, who set it, and when. Null in US dollars. */
export function rateNote(currency: Currency, rates: ExchangeRates | null): string | null {
  const rate = rates?.perUsd[currency];
  if (currency === 'USD' || !rates || !rate) return null;
  return en.money.rate(
    Number(rate).toFixed(2),
    currency,
    rates.source,
    day.format(new Date(`${rates.date}T00:00:00Z`)),
  );
}

/** Chooses the currency for the page. Hidden while only dollars are possible. */
export function CurrencyPicker({ id }: { id: string }) {
  const { currency, rates, choose } = useMoney();
  if (!rates || Object.keys(rates.perUsd).length < 2) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <label htmlFor={id} className="text-muted text-sm">
        {en.money.show}
      </label>
      <CurrencySelect id={id} value={currency} rates={rates} onChange={choose} />
    </div>
  );
}

export function CurrencySelect({
  id,
  value,
  rates,
  onChange,
}: {
  id: string;
  value: Currency;
  rates: ExchangeRates;
  onChange: (currency: Currency) => void;
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(event) => isCurrency(event.target.value) && onChange(event.target.value)}
      className="block min-h-11 max-w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg text-sm focus-visible:border-focus"
    >
      {(Object.keys(CURRENCY_NAMES) as Currency[])
        .filter((c) => rates.perUsd[c] || c === value)
        .map((c) => (
          <option key={c} value={c}>
            {CURRENCY_NAMES[c]}
          </option>
        ))}
    </select>
  );
}
