'use client';

import { forecast, type Setup, stressTest, type TwinPart } from '@omniop/chronotwin';
import type { TwinInputs } from '@omniop/contracts';
import { type ReactNode, useDeferredValue, useId, useMemo } from 'react';
import { en } from '../../lib/i18n/en';
import { PlusIcon } from '../icons';
import { rateNote, useMoney } from '../money-provider';
import { ScrollBox } from '../scroll-box';
import { BehaviourFields } from './behaviour';
import { Limits } from './limits';
import { MonthsChart } from './months-chart';
import { NumberField } from './number-field';
import { Outage, Traffic } from './trouble';
import { YearChart } from './year-chart';

export type TwinOption = { id: string; title: string; parts: TwinPart[] };

/**
 * ChronoTwin: a plan's AI bill played through ten thousand possible months, in the browser. Every
 * number here is arithmetic on listed prices and the behaviours shown; no AI is asked.
 */
export function StressTest({
  parts,
  usesPerPerson,
  people,
  inputs: live,
  onChange,
  budgetUsd,
  options = [],
  leftOut = [],
  children,
}: {
  parts: TwinPart[];
  usesPerPerson: number;
  people: number;
  inputs: TwinInputs;
  onChange: (inputs: TwinInputs) => void;
  budgetUsd?: number | undefined;
  /** The plan's options, this one included, to compare under the same stress. */
  options?: TwinOption[];
  /** Parts of the plan that no source lists a price for, so nothing here includes them. */
  leftOut?: string[];
  /** Saving, where there is somewhere to save to. */
  children?: ReactNode;
}) {
  const t = en.twin;
  const id = useId();
  const { about, currency, rates } = useMoney();
  // Typing stays quick: the months are played again a moment behind the fields.
  const inputs = useDeferredValue(live);
  const setup = useMemo<Setup>(
    () => ({ parts, inputs, usesPerPerson }),
    [parts, inputs, usesPerPerson],
  );
  const result = useMemo(() => stressTest({ ...setup, budgetUsd }), [setup, budgetUsd]);
  const year = useMemo(() => forecast({ ...setup, people, budgetUsd }), [setup, people, budgetUsd]);
  const compared = useMemo(
    () =>
      options.length > 1
        ? options.map((o) => ({ ...o, result: stressTest({ ...setup, parts: o.parts }) }))
        : [],
    [options, setup],
  );
  if (parts.length === 0) return <p className="text-muted text-sm">{t.nothing}</p>;

  const plan = Number(result.planUsd);
  const times = plan > 0 ? Number(result.badUsd) / plan : 0;
  const largest = Number(result.drivers[0]?.extraUsd ?? 0);
  const note = rateNote(currency, rates);
  const budget = budgetUsd === undefined ? {} : { budgetUsd };
  const crossing = year.crossesBudget;

  return (
    <div className="space-y-8">
      <div className="space-y-5">
        <p className="max-w-[52ch]">
          {t.verdict(about(result.planUsd), about(result.badUsd), times)}
        </p>
        <dl className="border-line border-b">
          {(
            [
              ['normal', result.normalUsd],
              ['bad', result.badUsd],
              ['veryBad', result.veryBadUsd],
            ] as const
          ).map(([key, usd]) => (
            <div
              key={key}
              className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 border-line border-t py-3 sm:grid-cols-[9rem_9rem_1fr]"
            >
              <dt>{t.figures[key].label}</dt>
              <dd className="text-right font-medium text-xl tabular-nums tracking-[-0.02em] sm:text-left">
                {about(usd)}
              </dd>
              <dd className="col-span-full text-muted text-sm sm:col-auto">
                {t.figures[key].help}
              </dd>
            </div>
          ))}
        </dl>
        {result.overBudgetPercent !== null && budgetUsd !== undefined ? (
          <p className="text-sm">{t.overBudget(result.overBudgetPercent, about(budgetUsd))}</p>
        ) : null}
        <MonthsChart result={result} {...budget} />
      </div>

      {result.drivers.length > 0 ? (
        <div className="space-y-3">
          <div>
            <h3 className="font-medium">{t.drivers.title}</h3>
            <p className="text-muted text-sm">{t.drivers.lede}</p>
          </div>
          <ol className="space-y-3">
            {result.drivers.map((d) => (
              <li key={d.factor}>
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span>{t.drivers.names[d.factor]}</span>
                  <span className="shrink-0 tabular-nums">+{about(d.extraUsd)}</span>
                </div>
                <div
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 bg-line-strong"
                  style={{ width: `${Math.max(1, (Number(d.extraUsd) / largest) * 100)}%` }}
                />
              </li>
            ))}
          </ol>
          {result.everyday.length > 0 ? (
            <p className="text-muted text-sm">
              {t.drivers.everyday(
                result.everyday.map((d) => t.drivers.names[d.factor].toLowerCase()),
              )}
            </p>
          ) : null}
        </div>
      ) : null}

      <Limits
        id={`${id}-limits`}
        setup={setup}
        result={result}
        onChange={(guards) => onChange({ ...live, guards })}
      />

      <div className="border-line border-b">
        <Fold title={t.behaviour.title}>
          <BehaviourFields id={`${id}-b`} parts={parts} inputs={live} onChange={onChange} />
        </Fold>

        <Fold title={t.year.title}>
          <div className="space-y-4">
            <div className="grid max-w-md grid-cols-2 gap-3">
              {(['usual', 'worst'] as const).map((side) => (
                <NumberField
                  key={side}
                  id={`${id}-growth-${side}`}
                  label={t.year.growth[side]}
                  value={live.growthPercent[side]}
                  min={-50}
                  max={300}
                  onChange={(n) => {
                    if (n === undefined) return;
                    const range = { ...live.growthPercent, [side]: n };
                    if (range.worst < range.usual) range[side === 'usual' ? 'worst' : 'usual'] = n;
                    onChange({ ...live, growthPercent: range });
                  }}
                />
              ))}
            </div>
            <YearChart forecast={year} {...budget} />
            <p className="text-sm">
              {t.year.total(about(year.yearUsd.usual))}{' '}
              {crossing ? t.year.crosses(crossing.usual, crossing.bad) : ''}
            </p>
          </div>
        </Fold>

        <Fold title={t.traffic.title} lede={t.traffic.lede}>
          <Traffic id={`${id}-t`} setup={setup} people={people} onChange={onChange} />
        </Fold>

        <Fold title={t.outage.title}>
          <Outage id={`${id}-o`} setup={setup} alternatives={options.map((o) => o.parts)} />
        </Fold>

        {compared.length > 0 ? (
          <Fold title={t.compare.title} lede={t.compare.lede}>
            <ScrollBox label={t.compare.title}>
              <table className="w-full min-w-96 text-sm tabular-nums">
                <thead>
                  <tr className="border-line-strong border-b text-muted">
                    <th scope="col" className="py-2 pr-3 text-left font-medium">
                      {t.compare.option}
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      {t.compare.plan}
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      {t.compare.normal}
                    </th>
                    <th scope="col" className="py-2 pl-3 text-right font-medium">
                      {t.compare.bad}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {compared.map((o) => (
                    <tr key={o.id} className="border-line border-b">
                      <th scope="row" className="py-2 pr-3 text-left font-normal">
                        {o.title}
                      </th>
                      <td className="px-3 py-2 text-right">{about(o.result.planUsd)}</td>
                      <td className="px-3 py-2 text-right">{about(o.result.normalUsd)}</td>
                      <td className="py-2 pl-3 text-right">{about(o.result.badUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollBox>
          </Fold>
        ) : null}
      </div>

      {children}
      <ul className="list-disc space-y-1 pl-5 text-muted text-sm">
        {leftOut.length > 0 ? <li>{t.leftOut(leftOut)}</li> : null}
        {t.notes.map((line) => (
          <li key={line}>{line}</li>
        ))}
        {note ? <li>{note}</li> : null}
      </ul>
    </div>
  );
}

function Fold({ title, lede, children }: { title: string; lede?: string; children: ReactNode }) {
  return (
    <details className="group border-line border-t">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
        <h3>{title}</h3>
        <span
          aria-hidden="true"
          className="text-muted transition-transform duration-150 group-open:rotate-45 motion-reduce:transition-none"
        >
          <PlusIcon />
        </span>
      </summary>
      <div className="space-y-4 pb-6">
        {lede ? <p className="text-muted text-sm">{lede}</p> : null}
        {children}
      </div>
    </details>
  );
}
