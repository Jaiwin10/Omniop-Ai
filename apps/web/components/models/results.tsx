'use client';

import type { ModelSummary, ResolvedField } from '@omniop/contracts';
import { en } from '../../lib/i18n/en';
import { Checkbox } from './checkbox';
import { formatDate, formatField, modelHref } from './format';

const COLUMNS = ['input_price', 'output_price', 'context_window', 'input_modalities'] as const;
/** One structure for every screen: cards on phones, aligned grid rows from 768 px. */
const ROW = 'md:grid md:grid-cols-[minmax(11rem,1.5fr)_repeat(4,minmax(0,1fr))_2.75rem] md:gap-4';

export const modelId = (m: ModelSummary) => `${m.providerId}/${m.modelKey}`;

/** The value alone, or why there is none. How sure Omniop is of it is on the model's page. */
function ListValue({ field, resolved }: { field: string; resolved: ResolvedField | undefined }) {
  const t = en.models;
  if (resolved?.status === 'disputed') {
    return <span className="text-danger-fg text-sm">{t.status.disputed}</span>;
  }
  if (!resolved || resolved.value === null) {
    return <span className="text-muted text-sm">{t.status.unknown}</span>;
  }
  return <span className="font-medium tabular-nums">{formatField(field, resolved.value)}</span>;
}

/** Where a row's values come from, and how recently the least recent of them was confirmed. */
function RowSources({ model }: { model: ModelSummary }) {
  const t = en.models;
  const shown = COLUMNS.flatMap((field) => model.fields[field] ?? []).filter(
    (f) => f.sources.length > 0,
  );
  if (shown.length === 0) return null;
  const names = [...new Set(shown.flatMap((f) => f.sources.map((s) => s.sourceId)))].map(
    (id) => t.sourceNames[id] ?? id,
  );
  const oldest = shown
    .map((f) => f.sources.map((s) => s.lastConfirmedAt).reduce((a, b) => (a > b ? a : b)))
    .reduce((a, b) => (a < b ? a : b));
  return (
    <p className="mt-1 text-muted text-xs">
      {t.rowSources(names.join(', '), formatDate(oldest.slice(0, 10)))}
    </p>
  );
}

/** Results, sorted by the stated fact and never ranked. */
export function Results(props: {
  models: ModelSummary[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  const t = en.models;
  return (
    <div>
      <div aria-hidden="true" className={`${ROW} hidden px-4 pb-2 text-muted text-sm md:grid`}>
        <span>{t.model}</span>
        {COLUMNS.map((field) => (
          <span key={field}>
            {t.fields[field]}
            {field.endsWith('price') ? (
              <span className="block text-xs">{t.perMillionShort}</span>
            ) : null}
          </span>
        ))}
        <span />
      </div>
      <ul className="space-y-3 md:space-y-0">
        {props.models.map((m) => (
          <li
            key={modelId(m)}
            className={`${ROW} rounded-2xl border border-line bg-surface p-4 md:items-start md:py-3 md:rounded-none md:border-x-0 md:border-b-0 md:bg-transparent`}
          >
            <div className="flex items-start justify-between gap-3 md:block">
              <div className="min-w-0">
                <a
                  href={modelHref(m.providerId, m.modelKey)}
                  className="inline-flex min-h-11 items-center font-medium underline-offset-4 hover:underline"
                >
                  {m.displayName}
                </a>
                <p className="text-muted text-sm">{m.providerName}</p>
                <p className="break-all font-mono text-muted text-xs">{m.modelKey}</p>
                <RowSources model={m} />
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3 md:contents">
              {COLUMNS.map((field) => (
                <div key={field} className="min-w-0 md:pt-2.5">
                  <dt className="text-muted text-xs md:sr-only">{t.fields[field]}</dt>
                  <dd>
                    <ListValue field={field} resolved={m.fields[field]} />
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-2 flex justify-end md:mt-0 md:block">
              <Checkbox
                ariaLabel={t.compareModel(m.displayName)}
                label={<span className="md:hidden">{t.compare}</span>}
                checked={props.selected.includes(modelId(m))}
                onChange={() => props.onToggle(modelId(m))}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
