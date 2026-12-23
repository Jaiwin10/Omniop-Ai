'use client';

import { BlueprintView } from '@omniop/contracts';
import { type KeyboardEvent, useEffect, useState } from 'react';
import { apiRequest, serverMessage } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { formatUsd } from '../../lib/money';
import { type OptionChoice, useOption } from '../../lib/use-option';
import { useMoney } from '../money-provider';
import { DecisionTable } from './decision-table';
import { Diagram } from './diagram';

const amount = new Intl.NumberFormat('en');
const day = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "Your budget: INR 1,500, about USD 16.23 (1 USD = 92.43 INR, <source>, 11 Dec 2026)." */
function budgetLine(budget: NonNullable<BlueprintView['budget']>): string {
  return en.blueprint.budget(
    `${budget.currency} ${amount.format(budget.amount)}`,
    formatUsd(budget.usd),
    budget.rate,
    budget.source,
    budget.rateDate ? day.format(new Date(`${budget.rateDate}T00:00:00Z`)) : null,
  );
}

const button =
  'inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent disabled:opacity-60';

/** The project's architecture options: design them, compare them, see what they assume. */
export function BlueprintSection({
  projectId,
  confirmed,
  onView,
  latest,
  choice,
  onReady,
  onDesigned,
}: {
  projectId: string;
  confirmed: boolean;
  /** A newer plan made elsewhere on the page (ProofLab's "use in my plan"), shown in place. */
  latest?: BlueprintView | null;
  /** Called once it is known whether a plan exists already. */
  onReady?: () => void;
  /** Called when the person has just had the options designed here. */
  onDesigned?: () => void;
  /** The option chosen for the whole page. */
  choice?: OptionChoice;
  /** Told about the latest options, so other sections (unit economics) can use them. */
  onView?: (view: BlueprintView | null) => void;
}) {
  const t = en.blueprint;
  const [view, setView] = useState<BlueprintView | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!confirmed) return;
    void apiRequest(`/v1/projects/${projectId}/blueprint`, {}, BlueprintView).then((result) => {
      if (result.ok) setView(result.data);
      setLoaded(true);
      onReady?.();
    });
  }, [projectId, confirmed, onReady]);

  useEffect(() => {
    if (latest) setView(latest);
  }, [latest]);

  useEffect(() => {
    onView?.(view);
  }, [view, onView]);

  async function design() {
    setBusy(true);
    setStatus(t.designing);
    const result = await apiRequest(
      `/v1/projects/${projectId}/blueprint`,
      { method: 'POST', json: {} },
      BlueprintView,
    );
    setBusy(false);
    if (result.ok) {
      setView(result.data);
      setStatus('');
      onDesigned?.();
    } else {
      setStatus(
        (result.code === 'quota_reached' ? serverMessage(result) : null) ??
          t.errors[result.code] ??
          t.errors.generic ??
          '',
      );
    }
  }

  if (!confirmed) return <p className="text-muted text-sm">{t.confirmFirst}</p>;
  if (!loaded) return null;

  return (
    <div className="space-y-4">
      {view ? (
        <p className="text-muted text-sm">{t.designedFrom(view.generation, view.briefVersion)}</p>
      ) : null}
      {view?.budget ? <p className="text-sm">{budgetLine(view.budget)}</p> : null}
      {view?.briefChanged ? <p className="font-medium text-sm">{t.briefChanged}</p> : null}
      {!view || view.briefChanged ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy} onClick={() => void design()} className={button}>
            {view ? t.regenerate : t.design}
          </button>
          <p role="status" className="text-muted text-sm">
            {status}
          </p>
        </div>
      ) : null}
      {view ? <Options view={view} {...(choice ? { choice } : {})} /> : null}
    </div>
  );
}

function Options({ view, choice }: { view: BlueprintView; choice?: OptionChoice }) {
  const t = en.blueprint;
  const { option, choose } = useOption(view, choice);
  const { show } = useMoney();
  if (!option) return null;
  const selected = view.options.indexOf(option);
  const setSelected = (index: number) => choose(view.options[index]?.id ?? '');
  const tabId = (i: number) => `blueprint-tab-${i}`;

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const last = view.options.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? selected === last
          ? 0
          : selected + 1
        : event.key === 'ArrowLeft'
          ? selected === 0
            ? last
            : selected - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    setSelected(next);
    document.getElementById(tabId(next))?.focus();
  }

  return (
    <div>
      <div
        role="tablist"
        aria-label={t.optionsLabel}
        onKeyDown={onKey}
        className="flex flex-wrap gap-2"
      >
        {view.options.map((o, i) => (
          <button
            key={o.id}
            id={tabId(i)}
            type="button"
            role="tab"
            aria-selected={i === selected}
            aria-controls="blueprint-panel"
            tabIndex={i === selected ? 0 : -1}
            onClick={() => setSelected(i)}
            className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-sm aria-selected:bg-fg aria-selected:text-canvas"
          >
            {o.title}
          </button>
        ))}
      </div>
      <div
        id="blueprint-panel"
        role="tabpanel"
        aria-labelledby={tabId(selected)}
        className="mt-4 space-y-5"
      >
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-muted text-sm">{t.rule}</dt>
            <dd>{option.criterion}</dd>
          </div>
          <div>
            <dt className="text-muted text-sm">{t.monthly}</dt>
            <dd>
              <span className="font-medium text-xl">
                {show(option.rangeUsd.low)} – {show(option.rangeUsd.high)}
              </span>{' '}
              <span className="text-muted text-sm">{t.estimate}</span>
              {option.budgetFit ? (
                <p className={option.budgetFit === 'within' ? 'text-sm' : 'font-medium text-sm'}>
                  {t.budgetFit[option.budgetFit]}
                </p>
              ) : null}
              <p className="text-muted text-sm">{t.rangeNote}</p>
            </dd>
          </div>
        </dl>
        {option.notes.length > 0 ? (
          <ul className="list-disc pl-5 text-sm">
            {option.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        ) : null}
        <DecisionTable option={option} />
        <section aria-labelledby="blueprint-diagram">
          <h3 id="blueprint-diagram" className="mb-2 font-medium">
            {t.diagramTitle}
          </h3>
          <Diagram option={option} />
        </section>
        <section aria-labelledby="blueprint-assumptions">
          <h3 id="blueprint-assumptions" className="mb-2 font-medium">
            {t.assumptions}
          </h3>
          <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
            {view.assumptions.map((a) => (
              <div key={a.id} className="contents">
                <dt className="text-muted">{a.label}</dt>
                <dd>
                  {a.value} <span className="text-muted">({t.origins[a.origin]})</span>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
