'use client';

import {
  BASE_SCENARIO,
  type BlueprintView,
  EconomicsInputs,
  EconomicsView,
  type Scenario,
} from '@omniop/contracts';
import { economicsFor } from '@omniop/economics';
import { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { type OptionChoice, useOption } from '../../lib/use-option';
import { EconomicsTable } from './table';

type Field = keyof EconomicsInputs;
const FIELDS: Field[] = [
  'pricePerCustomer',
  'payingPercent',
  'paymentFeePercent',
  'paymentFeeFixed',
  'hostingMonthly',
  'otherMonthly',
];
const PERCENT = new Set<Field>(['payingPercent', 'paymentFeePercent']);
const input =
  'block w-full rounded-xl border border-line-strong bg-surface px-3 py-2 min-h-11 text-fg focus-visible:border-focus';
const count = new Intl.NumberFormat('en');

/** The text a person types, turned into figures, or null while it is not valid. */
function parse(draft: Record<Field, string>): EconomicsInputs | null {
  const candidate = Object.fromEntries(
    FIELDS.map((f) => [
      f,
      PERCENT.has(f) ? (draft[f].trim() === '' ? Number.NaN : Number(draft[f])) : draft[f],
    ]),
  );
  const result = EconomicsInputs.safeParse(candidate);
  return result.success ? result.data : null;
}

/** Costs, revenue and margin of a chosen option, recalculated in the browser as figures change. */
export function UnitEconomics({
  projectId,
  view,
  choice,
}: {
  projectId: string;
  view: BlueprintView;
  choice?: OptionChoice;
}) {
  const t = en.economics;
  const [loaded, setLoaded] = useState<EconomicsView | null>(null);
  const [draft, setDraft] = useState<Record<Field, string> | null>(null);
  const [valid, setValid] = useState<EconomicsInputs | null>(null);
  const { option, choose } = useOption(view, choice);
  const [scenario, setScenario] = useState<Scenario>(BASE_SCENARIO);
  const [status, setStatus] = useState('');

  useEffect(() => {
    void apiRequest(`/v1/projects/${projectId}/economics`, {}, EconomicsView).then((result) => {
      if (!result.ok) return;
      setLoaded(result.data);
      setValid(result.data.inputs);
      setDraft(
        Object.fromEntries(FIELDS.map((f) => [f, String(result.data.inputs[f])])) as Record<
          Field,
          string
        >,
      );
    });
  }, [projectId]);

  const parsed = draft ? parse(draft) : null;
  const figures = parsed ?? valid;
  const result = useMemo(
    () =>
      option && figures && loaded
        ? economicsFor({ option, inputs: figures, scenario, usesPerPerson: loaded.usesPerPerson })
        : null,
    [option, figures, scenario, loaded],
  );
  if (!loaded || !draft || !option || !figures || !result) return null;

  function change(field: Field, value: string) {
    if (!draft) return;
    const next = { ...draft, [field]: value };
    setDraft(next);
    setStatus('');
    const ok = parse(next);
    if (ok) setValid(ok);
  }

  async function save() {
    if (!parsed) return;
    const saved = await apiRequest(
      `/v1/projects/${projectId}/economics`,
      { method: 'PUT', json: parsed },
      EconomicsView,
    );
    setStatus(saved.ok ? t.saved : t.saveFailed);
  }

  const price = Number(figures.pricePerCustomer);
  const breakEven =
    price === 0
      ? t.noPrice
      : result.breakEven === null
        ? t.noBreakEven
        : t.breakEven(count.format(result.breakEven));

  return (
    <div className="space-y-6">
      <div className="max-w-sm">
        <label htmlFor="economics-option" className="block font-medium text-sm">
          {t.option}
        </label>
        <select
          id="economics-option"
          value={option.id}
          onChange={(event) => choose(event.target.value)}
          className={input}
        >
          {view.options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.title}
            </option>
          ))}
        </select>
      </div>

      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <h3 className="font-medium">{t.figuresTitle}</h3>
        <p className="text-muted text-sm">{t.figuresLede}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <div key={f}>
              <label htmlFor={`economics-${f}`} className="block text-sm">
                {t.fields[f]}
              </label>
              <input
                id={`economics-${f}`}
                inputMode="decimal"
                autoComplete="off"
                value={draft[f]}
                onChange={(event) => change(f, event.target.value)}
                className={input}
              />
            </div>
          ))}
        </div>
        {parsed ? null : (
          <p role="alert" className="text-sm">
            {t.invalid}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={!parsed}
            className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent disabled:opacity-60"
          >
            {t.save}
          </button>
          <p role="status" className="text-muted text-sm">
            {status}
          </p>
        </div>
      </form>

      <fieldset className="space-y-3">
        <legend className="font-medium">{t.scenariosTitle}</legend>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={scenario.usageMultiplier === 2}
            onChange={(event) =>
              setScenario({ ...scenario, usageMultiplier: event.target.checked ? 2 : 1 })
            }
            className="size-5"
          />
          {t.scenarios.double}
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <ScenarioNumber
            id="economics-price-change"
            label={t.scenarios.priceChange}
            min={-90}
            max={300}
            value={scenario.aiPriceChangePercent}
            onChange={(n) => setScenario({ ...scenario, aiPriceChangePercent: n })}
          />
          <ScenarioNumber
            id="economics-cache"
            label={t.scenarios.cache}
            min={0}
            max={100}
            value={scenario.cacheReusePercent}
            onChange={(n) => setScenario({ ...scenario, cacheReusePercent: n })}
          />
        </div>
      </fieldset>

      <EconomicsTable rows={result.rows} />
      <p className="font-medium">{breakEven}</p>
      <ul className="list-disc space-y-1 pl-5 text-muted text-sm">
        <li>{t.estimate}</li>
        <li>{t.uses(loaded.usesPerPerson, en.blueprint.origins[loaded.usesOrigin] ?? '')}</li>
        {Number(figures.hostingMonthly) === 0 ? <li>{t.hostingMissing}</li> : null}
        {result.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </div>
  );
}

/** A whole-number what-if; values outside its range are clamped, never rejected. */
function ScenarioNumber(props: {
  id: string;
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div>
      <label htmlFor={props.id} className="block text-sm">
        {props.label}
      </label>
      <input
        id={props.id}
        type="number"
        step={1}
        min={props.min}
        max={props.max}
        value={props.value}
        onChange={(event) => {
          const n = Math.trunc(Number(event.target.value));
          props.onChange(Number.isFinite(n) ? Math.min(props.max, Math.max(props.min, n)) : 0);
        }}
        className={input}
      />
    </div>
  );
}
