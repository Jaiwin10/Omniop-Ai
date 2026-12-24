import type { ResolvedField } from '@omniop/contracts';
import { en } from '../../lib/i18n/en';
import { formatDate, formatField } from './format';

const DAY_MS = 86_400_000;
/**
 * One registry fact as people should read it: the value (or why there is none), then how sure
 * Omniop is of it in plain words, which opens into each source's value with its dates.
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
  const disputed = resolved.status === 'disputed';
  const days = Math.floor((now.getTime() - newest) / DAY_MS);
  return (
    <div>
      {resolved.value !== null ? (
        <p className="font-medium tabular-nums">{formatField(field, resolved.value)}</p>
      ) : null}
      {resolved.stale ? <p className="text-muted text-sm">{t.stale(days)}</p> : null}
      <details className="text-sm" open={disputed}>
        <summary
          className={`cursor-pointer py-1 decoration-line-strong underline-offset-4 hover:underline pointer-coarse:min-h-11 pointer-coarse:py-3 ${disputed ? 'font-medium text-danger-fg' : 'text-muted'}`}
        >
          {t.status[resolved.status]}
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
