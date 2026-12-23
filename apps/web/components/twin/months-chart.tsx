'use client';

import type { StressResult } from '@omniop/chronotwin';
import { useState } from 'react';
import { en } from '../../lib/i18n/en';
import { useMoney } from '../money-provider';

const count = new Intl.NumberFormat('en');

/**
 * Ten thousand simulated months, cheapest on the left. The months dearer than a "bad month" are
 * filled; the rest are quiet. The three figures above it say the same in words.
 */
export function MonthsChart({ result, budgetUsd }: { result: StressResult; budgetUsd?: number }) {
  const t = en.twin.months;
  const { about } = useMoney();
  const [active, setActive] = useState<number | null>(null);
  const bins = result.histogram;
  const first = bins[0];
  const last = bins.at(-1);
  if (!first || !last || bins.length < 2) return null;
  const plan = Number(result.planUsd);
  // The axis starts at the plan's own figure or below, so the two can be compared by eye.
  const marks = [
    { id: 'plan', label: t.plan, usd: plan },
    ...(budgetUsd !== undefined && budgetUsd <= last.toUsd * 1.25
      ? [{ id: 'budget', label: t.budget, usd: budgetUsd }]
      : []),
  ];
  const from = Math.min(first.fromUsd, ...marks.map((m) => m.usd)) * 0.97;
  const to = Math.max(last.toUsd, ...marks.map((m) => m.usd * 1.02));
  const x = (usd: number) => ((usd - from) / (to - from)) * 100;
  const tallest = Math.max(...bins.map((b) => b.months));
  const bad = Number(result.badUsd);
  const shown = active === null ? null : bins[active];

  return (
    <figure>
      <figcaption className="font-medium text-sm">{t.title}</figcaption>
      <p className="min-h-10 text-muted text-sm" aria-hidden="true">
        {shown
          ? t.bar(count.format(shown.months), about(shown.fromUsd), about(shown.toUsd))
          : t.hint}
      </p>
      <div
        role="img"
        aria-label={t.summary(about(result.normalUsd), about(result.badUsd))}
        className="relative mt-6 h-36 border-line-strong border-b"
        onPointerLeave={() => setActive(null)}
      >
        {bins.map((b, i) => (
          <div
            key={b.fromUsd}
            className="absolute inset-y-0"
            style={{ left: `${x(b.fromUsd)}%`, width: `${x(b.toUsd) - x(b.fromUsd)}%` }}
            onPointerEnter={() => setActive(i)}
            onPointerDown={() => setActive(i)}
          >
            <div
              className={`absolute inset-x-px bottom-0 rounded-t-sm ${
                b.fromUsd >= bad ? 'bg-accent' : 'bg-line-strong'
              } ${active === i ? 'opacity-70' : ''}`}
              style={{ height: `${(b.months / tallest) * 100}%` }}
            />
          </div>
        ))}
        {marks.map((m) => (
          <div
            key={m.id}
            className="pointer-events-none absolute inset-y-0 border-muted border-l-[1.5px] border-dashed"
            style={{ left: `${x(m.usd)}%` }}
          >
            <span
              className={`absolute bottom-full whitespace-nowrap text-muted text-xs ${
                x(m.usd) > 60 ? 'right-0' : 'left-0'
              }`}
            >
              {m.label}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-muted text-xs tabular-nums">
        <span>{about(from)}</span>
        <span>{t.orMore(about(to))}</span>
      </div>
      <p className="mt-2 flex items-center gap-2 text-muted text-xs">
        <span aria-hidden="true" className="size-2.5 rounded-sm bg-accent" />
        {t.legend}
      </p>
    </figure>
  );
}
