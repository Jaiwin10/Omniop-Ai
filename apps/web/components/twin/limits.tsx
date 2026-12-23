'use client';

import {
  bestLimits,
  type LimitGuard,
  type Setup,
  type StressResult,
  stressTest,
  suggestLimits,
} from '@omniop/chronotwin';
import type { TwinGuards } from '@omniop/contracts';
import { useMemo } from 'react';
import { en } from '../../lib/i18n/en';
import { useMoney } from '../money-provider';
import { NumberField } from './number-field';

const RANGE: Record<LimitGuard, [number, number]> = {
  maxSteps: [1, 100],
  maxRedo: [0, 10],
  maxHistory: [0, 200],
  cachePercent: [1, 100],
  maxAnswerTokens: [16, 200_000],
  dailyUses: [1, 100_000],
};

/** Limits as switches, each with what it takes off a bad month and what it asks of the app. */
export function Limits({
  id,
  setup,
  result,
  onChange,
}: {
  id: string;
  setup: Setup;
  result: StressResult;
  onChange: (guards: TwinGuards) => void;
}) {
  const t = en.twin.limits;
  const { about, currency, rates } = useMoney();
  const { parts, inputs, usesPerPerson } = setup;
  const { guards, ...behaviours } = inputs;
  const same = JSON.stringify(behaviours);
  // The order is set by what each saves on its own, so a row never jumps when it is switched on.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `same` stands for the behaviours.
  const start = useMemo(() => {
    const open = { ...setup, inputs: { ...inputs, guards: {} } };
    return { rows: suggestLimits(open), badUsd: stressTest(open).badUsd };
  }, [parts, same, usesPerPerson]);
  const now = useMemo(
    () => suggestLimits({ parts, inputs, usesPerPerson }),
    [parts, inputs, usesPerPerson],
  );
  const rows = [
    ...start.rows,
    ...now.filter((l) => l.on && !start.rows.some((r) => r.guard === l.guard)),
  ];
  const anyOn = Object.keys(guards).length > 0;
  const perUsd = currency === 'USD' ? 1 : Number(rates?.perUsd[currency] ?? 1);
  const cap = guards.monthlyCapUsd;

  function set(guard: keyof TwinGuards, value: number | undefined) {
    const { [guard]: _, ...rest } = guards;
    onChange(value === undefined ? rest : { ...rest, [guard]: value });
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-medium">{t.title}</h3>
        <p className="text-muted text-sm">{t.lede}</p>
      </div>
      <ul className="divide-y divide-line border-line border-y">
        {rows.map((row) => {
          const live = now.find((l) => l.guard === row.guard);
          const on = guards[row.guard] !== undefined;
          const value = guards[row.guard] ?? row.value;
          const saves = Number(live?.savesUsd ?? 0);
          const text = t.guards[row.guard];
          const [min, max] = RANGE[row.guard];
          return (
            <li key={row.guard} className="grid gap-x-4 gap-y-2 py-3 sm:grid-cols-[1fr_auto]">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={on}
                  aria-describedby={`${id}-${row.guard}-note`}
                  onChange={(event) => set(row.guard, event.target.checked ? row.value : undefined)}
                  className="mt-0.5 size-5 shrink-0 accent-[var(--o-accent)]"
                />
                <span className="min-w-0">
                  <span className="block text-sm">{text.label(value)}</span>
                  <span id={`${id}-${row.guard}-note`} className="block text-muted text-sm">
                    {text.note}
                  </span>
                </span>
              </label>
              <div className="flex items-center justify-between gap-3 pl-8 sm:justify-end sm:pl-0">
                <span className="text-sm tabular-nums sm:text-right">
                  {saves > 0.005
                    ? (on ? t.saving : t.wouldSave)(about(String(saves)))
                    : t.savesNothing}
                </span>
                {on ? (
                  <div className="w-24">
                    <NumberField
                      id={`${id}-${row.guard}`}
                      label={text.field}
                      hideLabel
                      value={value}
                      min={min}
                      max={max}
                      whole
                      onChange={(n) => n !== undefined && set(row.guard, n)}
                    />
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onChange(bestLimits(setup))}
          className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-sm hover:bg-raised"
        >
          {t.best}
        </button>
        {anyOn ? (
          <button
            type="button"
            onClick={() => onChange({})}
            className="inline-flex min-h-11 items-center px-2 text-sm underline underline-offset-4"
          >
            {t.none}
          </button>
        ) : null}
      </div>
      <p role="status" className="text-sm">
        {anyOn ? t.together(about(start.badUsd), about(result.badUsd)) : ''}
      </p>
      <div className="max-w-sm">
        <NumberField
          id={`${id}-cap`}
          label={t.cap(currency)}
          value={cap === undefined ? undefined : Math.round(cap * perUsd * 100) / 100}
          min={0.01 * perUsd}
          max={100_000_000 * perUsd}
          optional
          describedBy={`${id}-cap-note`}
          onChange={(n) => set('monthlyCapUsd', n === undefined ? undefined : n / perUsd)}
        />
        <p id={`${id}-cap-note`} className="mt-1 text-muted text-sm">
          {result.cap ? t.capHit(result.cap.monthsHitPercent, result.cap.badMonthDay) : t.capNote}
        </p>
      </div>
    </div>
  );
}
