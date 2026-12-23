'use client';

import type { Assumption, ProofRun } from '@omniop/contracts';
import { useId, useState } from 'react';
import { en } from '../../lib/i18n/en';
import { rateNote, useMoney } from '../money-provider';
import { atScale, timesMore, volumeOf } from './scale';

type Summary = ProofRun['summary'][number];

const t = en.prooflab.runs.scale;
const count = new Intl.NumberFormat('en');
const CHOICES = [1_000, 10_000, 100_000, 1_000_000];
const FALLBACK = 10_000;
const same = (a: Summary, b: Summary) => a.providerId === b.providerId && a.modelKey === b.modelKey;

/** The verdict carried to a month: what each model would cost and how many answers go wrong. */
export function AtYourScale({
  run,
  assumptions,
  best,
}: {
  run: ProofRun;
  assumptions: Assumption[];
  best: Summary;
}) {
  const fieldId = useId();
  // A forecast, so rounded, in the currency the rest of the plan is shown in.
  const { about, currency, rates } = useMoney();
  const rate = rateNote(currency, rates);
  const volume = volumeOf(assumptions);
  const planned = volume?.calls ?? FALLBACK;
  const [calls, setCalls] = useState(planned);
  const rows = atScale(run, calls);
  const topRow = rows.find((r) => same(r.summary, best));
  // The cheapest model a month that got something right, if it is clearly cheaper than the best.
  const cheapest = rows
    .filter((r) => r.summary.passed > 0 && topRow && !same(r.summary, best))
    .sort((a, b) => Number(a.monthlyUsd) - Number(b.monthlyUsd))[0];
  const times = cheapest && topRow ? timesMore(topRow.monthlyUsd, cheapest.monthlyUsd) : null;
  const choices = [...new Set([planned, ...CHOICES])].sort((a, b) => a - b);

  return (
    <section aria-labelledby={`${fieldId}-title`} className="space-y-3 border-line border-t pt-3">
      <h5 id={`${fieldId}-title`} className="font-medium">
        {t.title}
      </h5>
      <p className="text-sm">
        {volume
          ? t.planned(
              count.format(volume.calls),
              count.format(volume.people),
              count.format(volume.uses),
              volume.assumed,
            )
          : t.noPlan(count.format(FALLBACK))}
      </p>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label htmlFor={fieldId}>{t.uses}</label>
        <select
          id={fieldId}
          value={calls}
          onChange={(e) => setCalls(Number(e.target.value))}
          className="min-h-11 rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg"
        >
          {choices.map((n) => (
            <option key={n} value={n}>
              {n === planned && volume ? t.fromPlan(count.format(n)) : count.format(n)}
            </option>
          ))}
        </select>
      </div>
      {topRow ? (
        <p>
          {t.bestCosts(best.displayName, about(topRow.monthlyUsd), count.format(calls))}{' '}
          {cheapest && times
            ? t.cheaperCosts(
                cheapest.summary.displayName,
                about(cheapest.monthlyUsd),
                times,
                count.format(Math.max(0, cheapest.wrongPerMonth - topRow.wrongPerMonth)),
              )
            : null}
        </p>
      ) : null}
      <div className="overflow-x-auto">
        <table aria-label={t.caption} className="w-full min-w-[28rem] text-sm">
          <thead>
            <tr className="border-line border-b text-left">
              <th scope="col" className="py-2 pr-2 font-medium">
                {en.prooflab.runs.columns.model}
              </th>
              <th scope="col" className="px-2 py-2 font-medium">
                {t.monthly}
              </th>
              <th scope="col" className="px-2 py-2 font-medium">
                {t.wrong}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={`${r.summary.providerId}/${r.summary.modelKey}`}
                className="border-line border-b"
              >
                <th scope="row" className="py-2 pr-2 text-left font-normal">
                  {r.summary.displayName}
                </th>
                <td className="whitespace-nowrap px-2 py-2">{about(r.monthlyUsd)}</td>
                <td className="whitespace-nowrap px-2 py-2">
                  {t.wrongOf(count.format(r.wrongPerMonth), count.format(calls))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-muted text-sm">
        {t.how} {rate}
      </p>
    </section>
  );
}
