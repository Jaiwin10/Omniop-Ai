'use client';

import { CAPABILITY_IDS, CURRENCIES, type ProjectBrief, ProjectView } from '@omniop/contracts';
import { CAPABILITIES } from '@omniop/intelligence';
import { type ReactNode, useId, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { Checkbox } from '../models/checkbox';

type Fact = { value: unknown; origin: string; quote?: string };
const input =
  'block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-3 text-fg focus-visible:border-focus';
const number = new Intl.NumberFormat('en');

function show(key: string, fact: Fact | undefined): string {
  const t = en.projects;
  if (!fact) return t.notSet;
  const v = fact.value;
  if (key === 'budget' && v && typeof v === 'object') {
    const b = v as { amount: number; currency: string };
    return `${b.currency} ${number.format(b.amount)}`;
  }
  if (typeof v === 'number') return number.format(v);
  if (typeof v === 'boolean') return v ? t.yes : t.no;
  if (Array.isArray(v)) return v.join(', ');
  if (key === 'latency') return t.latency[String(v)] ?? String(v);
  return String(v);
}

function Origin({ fact }: { fact: Fact }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-xs">
      <span
        className={`rounded-full border px-2 py-0.5 ${fact.origin === 'assumed' ? 'border-dashed border-line-strong text-muted' : 'border-line-strong text-fg'}`}
      >
        {en.projects.origins[fact.origin] ?? fact.origin}
      </span>
      {fact.quote ? <span className="text-muted">“{fact.quote}”</span> : null}
    </span>
  );
}

const FACTS = [
  'productType',
  'monthlyUsers',
  'requestsPerUserPerMonth',
  'budget',
  'languages',
  'sensitiveData',
  'dataResidency',
  'latency',
] as const;

/** "Here's what I understood": each fact with where it came from, editable as a whole. */
export function BriefView(props: { view: ProjectView; onSaved: (view: ProjectView) => void }) {
  const t = en.projects;
  const id = useId();
  const brief = props.view.brief;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ProjectBrief>(brief);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const setFact = (key: string, value: unknown) =>
    setDraft((current) => {
      const next = { ...current } as Record<string, unknown>;
      if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) {
        delete next[key];
      } else {
        const was = (current as Record<string, unknown>)[key] as Fact | undefined;
        next[key] = { ...(was ?? {}), value, origin: was?.origin ?? 'edited' };
      }
      return next as ProjectBrief;
    });

  async function save() {
    setBusy(true);
    setError(false);
    const result = await apiRequest(
      `/v1/projects/${props.view.project.id}/brief`,
      { method: 'PUT', json: { brief: draft } },
      ProjectView,
    );
    setBusy(false);
    if (!result.ok) {
      setError(true);
      return;
    }
    setEditing(false);
    props.onSaved(result.data);
  }

  const field = (key: string, label: string, control: ReactNode) => (
    <div key={key} className="space-y-1">
      <label htmlFor={`${id}-${key}`} className="block font-medium text-sm">
        {label}
      </label>
      {control}
    </div>
  );
  const factValue = (key: string) =>
    (draft as unknown as Record<string, Fact | undefined>)[key]?.value;

  if (editing) {
    return (
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {field(
          'summary',
          t.facts.summary ?? '',
          <textarea
            id={`${id}-summary`}
            value={draft.summary}
            maxLength={500}
            rows={3}
            onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
            className={`${input} py-2`}
          />,
        )}
        {field(
          'productType',
          t.facts.productType ?? '',
          <input
            id={`${id}-productType`}
            value={String(factValue('productType') ?? '')}
            onChange={(event) => setFact('productType', event.target.value)}
            className={input}
          />,
        )}
        {(['monthlyUsers', 'requestsPerUserPerMonth'] as const).map((key) =>
          field(
            key,
            t.facts[key] ?? key,
            <input
              id={`${id}-${key}`}
              type="number"
              min="0"
              inputMode="numeric"
              value={factValue(key) === undefined ? '' : String(factValue(key))}
              onChange={(event) =>
                setFact(key, event.target.value === '' ? undefined : Number(event.target.value))
              }
              className={input}
            />,
          ),
        )}
        <fieldset className="space-y-1">
          <legend className="font-medium text-sm">{t.facts.budget}</legend>
          <div className="flex gap-2">
            <label className="sr-only" htmlFor={`${id}-budget-amount`}>
              {t.money.amount}
            </label>
            <input
              id={`${id}-budget-amount`}
              type="number"
              min="0"
              value={
                (factValue('budget') as { amount?: number } | undefined)?.amount === undefined
                  ? ''
                  : String((factValue('budget') as { amount: number }).amount)
              }
              onChange={(event) => {
                const currency =
                  (factValue('budget') as { currency?: string } | undefined)?.currency ?? 'USD';
                setFact(
                  'budget',
                  event.target.value === ''
                    ? undefined
                    : { amount: Number(event.target.value), currency },
                );
              }}
              className={input}
            />
            <label className="sr-only" htmlFor={`${id}-budget-currency`}>
              {t.money.currency}
            </label>
            <select
              id={`${id}-budget-currency`}
              value={(factValue('budget') as { currency?: string } | undefined)?.currency ?? 'USD'}
              onChange={(event) => {
                const amount = (factValue('budget') as { amount?: number } | undefined)?.amount;
                if (amount !== undefined)
                  setFact('budget', { amount, currency: event.target.value });
              }}
              className={`${input} w-28`}
            >
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </fieldset>
        {field(
          'languages',
          t.facts.languages ?? '',
          <input
            id={`${id}-languages`}
            value={((factValue('languages') as string[] | undefined) ?? []).join(', ')}
            onChange={(event) =>
              setFact(
                'languages',
                event.target.value
                  .split(',')
                  .map((l) => l.trim())
                  .filter(Boolean),
              )
            }
            className={input}
          />,
        )}
        {field(
          'sensitiveData',
          t.facts.sensitiveData ?? '',
          <select
            id={`${id}-sensitiveData`}
            value={
              factValue('sensitiveData') === undefined ? '' : String(factValue('sensitiveData'))
            }
            onChange={(event) =>
              setFact(
                'sensitiveData',
                event.target.value === '' ? undefined : event.target.value === 'true',
              )
            }
            className={input}
          >
            <option value="">{t.notSet}</option>
            <option value="true">{t.yes}</option>
            <option value="false">{t.no}</option>
          </select>,
        )}
        {field(
          'dataResidency',
          t.facts.dataResidency ?? '',
          <input
            id={`${id}-dataResidency`}
            value={String(factValue('dataResidency') ?? '')}
            onChange={(event) => setFact('dataResidency', event.target.value)}
            className={input}
          />,
        )}
        {field(
          'latency',
          t.facts.latency ?? '',
          <select
            id={`${id}-latency`}
            value={String(factValue('latency') ?? '')}
            onChange={(event) => setFact('latency', event.target.value || undefined)}
            className={input}
          >
            <option value="">{t.notSet}</option>
            <option value="interactive">{t.latency.interactive}</option>
            <option value="batch">{t.latency.batch}</option>
          </select>,
        )}
        <fieldset>
          <legend className="mb-1 font-medium text-sm">{t.facts.capabilities}</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2">
            {CAPABILITY_IDS.map((capability) => (
              <Checkbox
                key={capability}
                checked={draft.capabilities.some((c) => c.id === capability)}
                onChange={(on) =>
                  setDraft({
                    ...draft,
                    capabilities: on
                      ? [...draft.capabilities, { id: capability, origin: 'edited' }]
                      : draft.capabilities.filter((c) => c.id !== capability),
                  })
                }
                label={CAPABILITIES[capability].name}
              />
            ))}
          </div>
        </fieldset>
        {error ? (
          <p role="alert" className="text-danger-fg text-sm">
            {t.saveFailed}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent"
          >
            {t.save}
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(brief);
              setEditing(false);
            }}
            className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5"
          >
            {t.cancel}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-fg">{brief.summary}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {FACTS.map((key) => {
          const fact = (brief as unknown as Record<string, Fact | undefined>)[key];
          return (
            <fieldset key={key} className="min-w-0 space-y-1">
              <legend className="text-muted text-sm">{t.facts[key]}</legend>
              <p className={fact ? 'font-medium' : 'text-muted'}>{show(key, fact)}</p>
              {fact ? <Origin fact={fact} /> : null}
            </fieldset>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => {
          setDraft(brief);
          setEditing(true);
        }}
        className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-sm hover:bg-raised"
      >
        {t.edit}
      </button>
    </div>
  );
}
