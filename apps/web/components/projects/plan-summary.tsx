'use client';

import type { BlueprintView, Component } from '@omniop/contracts';
import { en } from '../../lib/i18n/en';
import { type OptionChoice, useOption } from '../../lib/use-option';
import { CurrencyPicker, rateNote, useMoney } from '../money-provider';

const count = new Intl.NumberFormat('en');
type Option = BlueprintView['options'][number];

const modelsOf = (option: Option) => [
  ...new Set(option.choices.flatMap((c) => (c.model ? [c.model.displayName] : []))),
];

/**
 * The answer first: what the chosen option costs, for how many people, on which models, and what
 * the figure leaves out. Choosing another option here changes every section below.
 */
export function PlanSummary({
  view,
  components,
  openQuestions,
  choice,
}: {
  view: BlueprintView;
  components: Component[];
  openQuestions: number;
  choice?: OptionChoice;
}) {
  const t = en.planSummary;
  const { show, currency, rates } = useMoney();
  const { option, choose } = useOption(view, choice);
  if (!option) return null;

  const people = view.assumptions.find((a) => a.id === 'monthlyUsers');
  const users = people ? Number(people.value) : 0;
  const needAi = components.filter((c) => c.verdict !== 'no_ai').length;
  const gaps = option.choices.filter((c) => c.kind === 'gap').map((c) => c.componentName);
  const models = modelsOf(option);
  const note = rateNote(currency, rates);
  const checks = [
    ...(view.briefChanged ? [en.blueprint.briefChanged] : []),
    ...(gaps.length > 0 ? [t.gaps(gaps)] : []),
    ...(option.choices.some((c) => c.model?.stale) ? [t.stale] : []),
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-muted text-sm">{t.costLabel}</p>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
          <span className="font-medium text-4xl leading-tight tracking-[-0.03em] sm:text-5xl">
            {show(option.monthlyUsd)}
          </span>
          <span className="text-muted">
            {users > 0 ? t.forPeople(count.format(users), people?.origin === 'assumed') : t.aMonth}
          </span>
        </p>
        <p className="mt-2 text-muted text-sm">
          {t.range(show(option.rangeUsd.low), show(option.rangeUsd.high))}
        </p>
        <a
          href="#project-twin"
          className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
        >
          {t.stress}
        </a>
        {note ? <p className="mt-1 text-muted text-sm">{note}</p> : null}
        <div className="mt-3">
          <CurrencyPicker id="plan-currency" />
        </div>
      </div>

      {view.options.length > 1 ? (
        <fieldset>
          <legend className="mb-2 font-medium text-sm">{t.compare}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {view.options.map((o) => (
              <label
                key={o.id}
                className="flex cursor-pointer items-start gap-3 rounded-xl border border-line px-4 py-3 hover:bg-raised has-checked:border-line-strong has-checked:bg-raised has-focus-visible:outline-2 has-focus-visible:outline-focus has-focus-visible:outline-offset-2"
              >
                <input
                  type="radio"
                  name="plan-option"
                  value={o.id}
                  checked={o.id === option.id}
                  onChange={() => choose(o.id)}
                  className="mt-1 size-4 shrink-0 accent-[var(--o-accent)]"
                />
                <span className="min-w-0">
                  <span className="block font-medium text-sm">{o.title}</span>
                  <span className="block text-sm">{t.perMonth(show(o.monthlyUsd))}</span>
                  <span className="block text-muted text-sm">{modelsOf(o).join(', ')}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-muted">{t.models}</dt>
          <dd>{models.length > 0 ? models.join(', ') : t.noModels}</dd>
        </div>
        <div>
          <dt className="text-muted">{t.needAi}</dt>
          <dd>{t.needAiValue(needAi, components.length)}</dd>
        </div>
        <div>
          <dt className="text-muted">{option.budgetFit ? t.budget : t.perPerson}</dt>
          <dd>
            {option.budgetFit
              ? en.blueprint.budgetFit[option.budgetFit]
              : users > 0
                ? t.perMonth(show(String(Number(option.monthlyUsd) / users)))
                : '—'}
          </dd>
        </div>
      </dl>

      {checks.length > 0 || openQuestions > 0 ? (
        <div className="border-line border-t pt-4 text-sm">
          <h3 className="mb-1 font-medium">{t.checksTitle}</h3>
          <ul className="list-disc space-y-1 pl-5">
            {checks.map((line) => (
              <li key={line}>{line}</li>
            ))}
            {openQuestions > 0 ? (
              <li>
                <a href="#project-questions" className="underline underline-offset-4">
                  {t.questions(openQuestions)}
                </a>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <a
          href="#project-prooflab"
          className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent"
        >
          {t.test}
        </a>
        <a
          href="#project-handoff"
          className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 hover:bg-raised"
        >
          {t.handoff}
        </a>
      </div>
      <p className="text-muted text-sm">{t.leavesOut}</p>
    </div>
  );
}
