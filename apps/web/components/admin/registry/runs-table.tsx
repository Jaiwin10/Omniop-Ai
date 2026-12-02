import type { RegistryRunView } from '@omniop/contracts';
import { en } from '../../../lib/i18n/en';

const when = (iso: string) =>
  new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
const number = new Intl.NumberFormat('en');
const cell = 'border-line border-t px-3 py-3 text-left align-top';
const head = 'px-3 pb-2 text-left font-medium text-muted text-sm';
const COUNTED = ['offerings', 'inserted', 'confirmed', 'disputesOpened'] as const;

/** The latest run of each source: what it changed, or why it failed. */
export function RunsTable({ runs }: { runs: RegistryRunView[] }) {
  const t = en.registry.runs;
  if (runs.length === 0) return <p className="text-muted">{t.empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
        <thead>
          <tr>
            <th className={head}>{t.source}</th>
            <th className={head}>{t.status}</th>
            <th className={head}>{t.when}</th>
            <th className={head}>{t.changes}</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => (
            <tr key={run.id}>
              <td className={`${cell} font-medium`}>{run.sourceName}</td>
              <td className={cell}>
                <span className={run.status === 'failed' ? 'text-danger-fg' : undefined}>
                  {t.statuses[run.status]}
                </span>
              </td>
              <td className={`${cell} whitespace-nowrap text-muted`}>{when(run.startedAt)}</td>
              <td className={cell}>
                {run.status === 'failed' ? (
                  <span className="text-muted">
                    {t.failedBecause} {run.error ?? '—'}
                  </span>
                ) : run.counts ? (
                  <ul className="flex flex-wrap gap-x-4 gap-y-1">
                    {COUNTED.map((key) => (
                      <li key={key}>
                        <span className="font-medium tabular-nums">
                          {number.format(run.counts?.[key] ?? 0)}
                        </span>{' '}
                        <span className="text-muted">{t.counts[key]}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
