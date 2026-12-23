'use client';

import type { Forecast } from '@omniop/chronotwin';
import { useState } from 'react';
import { en } from '../../lib/i18n/en';
import { useMoney } from '../money-provider';
import { ScrollBox } from '../scroll-box';

const count = new Intl.NumberFormat('en');

/** Twelve months of growth: the usual month as a line, and the range eight in ten fall inside. */
export function YearChart({ forecast, budgetUsd }: { forecast: Forecast; budgetUsd?: number }) {
  const t = en.twin.year;
  const { about } = useMoney();
  const [active, setActive] = useState(11);
  const { months } = forecast;
  const top = Math.max(...months.map((m) => Number(m.badUsd)), budgetUsd ?? 0) * 1.05 || 1;
  const x = (i: number) => (i / 11) * 100;
  const y = (usd: string | number) => 100 - (Number(usd) / top) * 100;
  const line = months.map((m, i) => `${x(i)},${y(m.usualUsd)}`).join(' ');
  const band = [
    ...months.map((m, i) => `${x(i)},${y(m.badUsd)}`),
    ...months.map((m, i) => `${x(i)},${y(m.lowUsd)}`).reverse(),
  ].join(' ');
  const shown = months[active] ?? months[11];
  const inBudget = budgetUsd !== undefined && budgetUsd < top;

  return (
    <figure>
      <p className="min-h-10 text-sm">
        {shown
          ? t.month(
              shown.month,
              about(shown.usualUsd),
              about(shown.badUsd),
              count.format(shown.people),
            )
          : null}
      </p>
      <div
        role="img"
        aria-label={t.summary(
          about(months[0]?.usualUsd ?? '0'),
          about(months[11]?.usualUsd ?? '0'),
          about(months[11]?.badUsd ?? '0'),
        )}
        className="relative mt-3 h-44 border-line-strong border-b"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          <polygon points={band} className="fill-accent opacity-15" />
          <polyline
            points={line}
            fill="none"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            className="stroke-accent"
          />
        </svg>
        {inBudget ? (
          <div
            className="pointer-events-none absolute inset-x-0 border-muted border-t-[1.5px] border-dashed"
            style={{ top: `${y(budgetUsd)}%` }}
          >
            <span className="absolute bottom-full left-0 pb-0.5 text-muted text-xs">
              {t.budget(about(budgetUsd))}
            </span>
          </div>
        ) : null}
        {shown ? (
          <>
            <div
              className="pointer-events-none absolute inset-y-0 w-px bg-line-strong"
              style={{ left: `${x(active)}%` }}
            />
            <div
              className="-translate-x-1/2 -translate-y-1/2 pointer-events-none absolute size-2.5 rounded-full bg-accent ring-2 ring-surface"
              style={{ left: `${x(active)}%`, top: `${y(shown.usualUsd)}%` }}
            />
          </>
        ) : null}
        {months.map((m, i) => (
          <div
            key={m.month}
            className="-translate-x-1/2 absolute inset-y-0"
            style={{ left: `${x(i)}%`, width: `${100 / 11}%` }}
            onPointerEnter={() => setActive(i)}
            onPointerDown={() => setActive(i)}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-muted text-xs">
        <span>{t.first}</span>
        <span>{t.last}</span>
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted text-xs">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-accent" />
          {t.usualKey}
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-4 rounded-sm bg-accent opacity-25" />
          {t.rangeKey}
        </span>
      </p>
      <details className="mt-2 text-sm">
        <summary className="inline-flex min-h-11 cursor-pointer items-center underline underline-offset-4">
          {t.table}
        </summary>
        <ScrollBox label={t.title}>
          <table className="w-full min-w-96 text-sm tabular-nums">
            <thead>
              <tr className="border-line-strong border-b text-muted">
                <th scope="col" className="py-2 pr-3 text-left font-medium">
                  {t.columns.month}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t.columns.people}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t.columns.usual}
                </th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">
                  {t.columns.bad}
                </th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month} className="border-line border-b">
                  <th scope="row" className="py-2 pr-3 text-left font-normal">
                    {m.month}
                  </th>
                  <td className="px-3 py-2 text-right">{count.format(m.people)}</td>
                  <td className="px-3 py-2 text-right">{about(m.usualUsd)}</td>
                  <td className="py-2 pl-3 text-right">{about(m.badUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollBox>
      </details>
    </figure>
  );
}
