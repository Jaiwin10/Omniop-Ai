'use client';

import type { DisputeView } from '@omniop/contracts';
import { Fragment, useState } from 'react';
import { en } from '../../../lib/i18n/en';
import { ResolveForm } from './resolve-form';

const date = (iso: string) =>
  new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(iso));
const cell = 'border-line border-t px-3 py-3 text-left align-top';
const head = 'px-3 pb-2 text-left font-medium text-muted text-sm';
const action =
  'inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-fg text-sm hover:bg-raised';

const fieldLabel = (field: string) =>
  (en.registry.fields as Record<string, string>)[field] ?? field;

/** Open disagreements between sources, each with a form to record the checked value. */
export function DisputesTable(props: {
  disputes: DisputeView[];
  total: number;
  onResolved: () => void;
}) {
  const t = en.registry.disputes;
  const [open, setOpen] = useState<string | null>(null);
  if (props.disputes.length === 0) return <p className="text-muted">{t.empty}</p>;
  return (
    <div className="space-y-3">
      {props.total > props.disputes.length ? (
        <p className="text-muted text-sm">{t.showing(props.disputes.length, props.total)}</p>
      ) : null}
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr>
              <th className={head}>{t.model}</th>
              <th className={head}>{t.field}</th>
              <th className={head}>{t.sources}</th>
              <th className={head}>{t.since}</th>
              <th className={head}>
                <span className="sr-only">{t.resolve}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {props.disputes.map((dispute) => (
              <Fragment key={dispute.id}>
                <tr>
                  <td className={cell}>
                    <span className="block font-medium">{dispute.displayName}</span>
                    <span className="block text-muted">{dispute.providerName}</span>
                    <span className="block break-all font-mono text-muted text-xs">
                      {dispute.modelKey}
                    </span>
                  </td>
                  <td className={cell}>{fieldLabel(dispute.field)}</td>
                  <td className={cell}>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                      {dispute.values.map((v) => (
                        <Fragment key={v.sourceId}>
                          <dt className="text-muted">{v.sourceName}</dt>
                          <dd className="font-mono tabular-nums">{v.value}</dd>
                        </Fragment>
                      ))}
                    </dl>
                  </td>
                  <td className={`${cell} whitespace-nowrap text-muted`}>
                    {date(dispute.openedAt)}
                  </td>
                  <td className={cell}>
                    {open === dispute.id ? (
                      <button type="button" className={action} onClick={() => setOpen(null)}>
                        {t.cancel}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={action}
                        aria-label={`${t.resolve} ${dispute.displayName}, ${fieldLabel(dispute.field)}`}
                        aria-expanded={false}
                        onClick={() => setOpen(dispute.id)}
                      >
                        {t.resolve}
                      </button>
                    )}
                  </td>
                </tr>
                {open === dispute.id ? (
                  <tr>
                    <td colSpan={5} className="border-line border-t bg-raised px-3 py-4">
                      <ResolveForm
                        disputeId={dispute.id}
                        field={dispute.field}
                        onResolved={() => {
                          setOpen(null);
                          props.onResolved();
                        }}
                      />
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
