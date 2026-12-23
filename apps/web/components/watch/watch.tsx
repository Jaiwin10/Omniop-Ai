'use client';

import { type BlueprintView, WatchView } from '@omniop/contracts';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { type OptionChoice, useOption } from '../../lib/use-option';
import { useMoney } from '../money-provider';

const day = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
const button = 'inline-flex min-h-11 items-center rounded-full px-5 text-sm';

/** Watch one option; each change that touches it is explained with its impact and choices. */
export function StackWatch({
  projectId,
  view,
  choice: shared,
}: {
  projectId: string;
  view: BlueprintView;
  choice?: OptionChoice;
}) {
  const t = en.watch;
  const { show } = useMoney();
  const path = `/v1/projects/${projectId}/watch`;
  const [watch, setWatch] = useState<WatchView | null>(null);
  const [loaded, setLoaded] = useState(false);
  const { option, choose } = useOption(view, shared);
  const choice = option?.id ?? '';
  const [status, setStatus] = useState('');

  useEffect(() => {
    void apiRequest(path, {}, WatchView).then((result) => {
      setWatch(result.ok ? result.data : null);
      setLoaded(true);
    });
  }, [path]);

  async function act(method: string, suffix = '', json: unknown = {}) {
    setStatus('');
    const result = await apiRequest(
      `${path}${suffix}`,
      { method, json },
      method === 'DELETE' ? undefined : WatchView,
    );
    if (!result.ok) {
      setStatus(t.errors.generic ?? '');
      return;
    }
    setWatch(method === 'DELETE' ? null : (result.data as WatchView));
  }

  if (!loaded) return null;
  if (!watch) {
    return (
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 grow sm:max-w-sm">
          <label htmlFor="watch-option" className="block text-sm">
            {t.choose}
          </label>
          <select
            id="watch-option"
            value={choice}
            onChange={(e) => choose(e.target.value)}
            className="block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg"
          >
            {view.options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => void act('PUT', '', { architectureId: choice })}
          className={`${button} bg-accent font-medium text-on-accent`}
        >
          {t.start}
        </button>
        <p role="status" className="text-muted text-sm">
          {status}
        </p>
      </div>
    );
  }

  const open = watch.alerts.filter((a) => a.resolvedAt === null);
  const earlier = watch.alerts.filter((a) => a.resolvedAt !== null);
  const { beforeUsd, afterUsd } = watch.impact;
  return (
    <div className="space-y-4">
      <p className="text-sm">
        {t.watching(watch.optionTitle, day.format(new Date(watch.watchedAt)))}{' '}
        <span className="text-muted">
          {watch.checkedAt ? t.checked(day.format(new Date(watch.checkedAt))) : t.notChecked}
        </span>
      </p>
      <p className="text-sm">
        {afterUsd === null
          ? t.costUnknown(show(beforeUsd))
          : t.cost(show(beforeUsd), show(afterUsd))}
      </p>
      {open.length === 0 ? (
        <p className="font-medium">{t.noChanges}</p>
      ) : (
        <ul className="space-y-3">
          {open.map((a) => (
            <li key={a.id} className="space-y-1 rounded-xl border border-line-strong p-4 text-sm">
              <p className="font-medium">{t.describe(a.change)}</p>
              {a.components.length > 0 ? <p>{t.affects(a.components)}</p> : null}
              <p>{a.stillWorks ? t.stillWorks : t.stopsWorking}</p>
              <p>
                {a.todayPick === null
                  ? t.todayNone
                  : a.todayPick.displayName === a.change.displayName
                    ? t.todaySame
                    : t.todayPick(
                        a.todayPick.displayName,
                        a.todayPick.monthlyUsd ? show(a.todayPick.monthlyUsd) : '—',
                      )}
              </p>
              <p className="text-muted">
                <a
                  href="#project-prooflab"
                  className="inline-flex min-h-11 items-center underline-offset-2 hover:underline"
                >
                  {t.tryInProofLab}
                </a>{' '}
                · {t.redesign}
              </p>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void act('POST', '/check')}
          className={`${button} border border-line-strong hover:bg-raised`}
        >
          {t.check}
        </button>
        {open.length > 0 ? (
          <button
            type="button"
            onClick={() => void act('POST', '/keep')}
            className={`${button} bg-accent font-medium text-on-accent`}
          >
            {t.keep}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => void act('DELETE')}
          className={`${button} border border-line-strong hover:bg-raised`}
        >
          {t.stop}
        </button>
      </div>
      <p role="status" className="text-muted text-sm">
        {status}
      </p>
      {earlier.length > 0 ? (
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm">
            {t.earlier}
          </summary>
          <ul className="list-disc space-y-1 pl-5 text-muted text-sm">
            {earlier.map((a) => (
              <li key={a.id}>
                {t.describe(a.change)} ({day.format(new Date(a.createdAt))})
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
