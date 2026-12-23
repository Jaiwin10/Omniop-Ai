import type { ModelDetail } from '@omniop/contracts';
import { en } from '../../lib/i18n/en';
import { CostCalculator } from './cost-calculator';
import { formatDate, formatField } from './format';
import { GROUPS } from './groups';
import { PlanPrompt } from './plan-prompt';
import { ValueCell } from './value-cell';

/** Every fact the registry holds about one model, grouped, with what changed over time. */
export function DetailView({ detail }: { detail: ModelDetail }) {
  const t = en.models;
  const { model } = detail;
  // Only real changes: fields where one source reported more than one value over time.
  const counts = new Map<string, number>();
  for (const h of detail.history) {
    const key = `${h.field}|${h.sourceId}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const changes = detail.history.filter((h) => (counts.get(`${h.field}|${h.sourceId}`) ?? 0) > 1);
  const day = (iso: string) => formatDate(iso.slice(0, 10));

  return (
    <div className="space-y-8">
      <div>
        <a
          href="/models"
          className="inline-flex min-h-11 items-center text-muted text-sm hover:underline"
        >
          ← {t.back}
        </a>
        <h1 className="font-medium text-3xl tracking-[-0.03em]">{model.displayName}</h1>
        <p className="mt-1 text-muted">{model.providerName}</p>
        <p className="break-all font-mono text-muted text-sm">{model.modelKey}</p>
      </div>
      {detail.openDisputes.length > 0 ? (
        <p className="rounded-xl border border-danger-fg/40 bg-raised px-4 py-3 text-sm">
          {t.disputedFields(detail.openDisputes.map((f) => t.fields[f] ?? f).join(', '))}
        </p>
      ) : null}
      <CostCalculator model={model} />
      <div className="grid gap-6 md:grid-cols-2">
        {GROUPS.map((group) => (
          <section
            key={group.id}
            aria-labelledby={`group-${group.id}`}
            className="rounded-2xl border border-line bg-surface p-5"
          >
            <h2 id={`group-${group.id}`} className="mb-3 font-medium text-lg">
              {t.groups[group.id]}
            </h2>
            <dl className="space-y-3">
              {group.fields.map((field) => (
                <div
                  key={field}
                  className="grid grid-cols-1 gap-1 sm:grid-cols-[10rem_1fr] sm:gap-3"
                >
                  <dt className="text-muted text-sm">
                    {t.fields[field]}
                    {field.endsWith('price') ? (
                      <span className="block text-xs">{t.perMillionShort}</span>
                    ) : null}
                  </dt>
                  <dd>
                    <ValueCell field={field} resolved={model.fields[field]} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <section
        aria-labelledby="model-changes"
        className="rounded-2xl border border-line bg-surface p-5"
      >
        <h2 id="model-changes" className="mb-3 font-medium text-lg">
          {t.changes}
        </h2>
        {changes.length === 0 ? (
          <p className="text-muted text-sm">{t.noChanges}</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {changes.map((h) => (
              <li
                key={`${h.field}-${h.sourceId}-${h.firstSeenAt}`}
                className="flex flex-wrap gap-x-3"
              >
                <span className="text-muted">{t.fields[h.field] ?? h.field}</span>
                <span className="font-medium tabular-nums">{formatField(h.field, h.value)}</span>
                <span className="text-muted">{t.sourceNames[h.sourceId] ?? h.sourceName}</span>
                <span className="text-muted">
                  {t.seen(day(h.firstSeenAt), day(h.lastConfirmedAt))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <PlanPrompt />
    </div>
  );
}
