import type { ResolvedField } from '@omniop/contracts';
import { en } from '../../lib/i18n/en';
import { formatDate, formatField } from './format';

const DAY_MS = 86_400_000;
const chip: Record<ResolvedField['status'], string> = {
  verified: 'border-accent text-fg',
  agreed: 'border-line-strong text-fg',
  'single-source': 'border-line text-muted',
  disputed: 'border-danger-fg text-danger-fg',
  unknown: 'border-line text-muted',
};

/**
 * One registry fact as people should read it: the value (or why there is none), its status in
 * plain words, staleness, and each source's value with its dates on request.
 */
export function ValueCell({
  field,
  resolved,
  now = new Date(),
}: {
  field: string;
  resolved: ResolvedField | undefined;
  now?: Date;
}) {
  const t = en.models;
  if (!resolved || resolved.status === 'unknown') {
    return <span className="text-muted">{t.status.unknown}</span>;
  }
  const newest = Math.max(...resolved.sources.map((s) => Date.parse(s.lastConfirmedAt)));
  const days = Math.floor((now.getTime() - newest) / DAY_MS);
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {resolved.value !== null ? (
          <span className="font-medium tabular-nums">{formatField(field, resolved.value)}</span>
        ) : null}
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs ${chip[resolved.status]}`}
        >
          {t.status[resolved.status]}
        </span>
      </div>
      {resolved.stale ? <p className="text-muted text-xs">{t.stale(days)}</p> : null}
      <details className="text-sm" open={resolved.status === 'disputed'}>
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-muted hover:text-fg">
          {t.sources}
        </summary>
        <ul className="mt-1 space-y-1">
          {resolved.sources.map((source) => (
            <li key={source.sourceId} className="text-muted">
              <span className="text-fg">{t.sourceNames[source.sourceId] ?? source.sourceId}</span>{' '}
              <span className="tabular-nums text-fg">{formatField(field, source.value)}</span>
              <br />
              <span className="text-xs">
                {t.firstSeen(formatDate(source.firstSeenAt.slice(0, 10)))} ·{' '}
                {t.confirmed(formatDate(source.lastConfirmedAt.slice(0, 10)))}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
