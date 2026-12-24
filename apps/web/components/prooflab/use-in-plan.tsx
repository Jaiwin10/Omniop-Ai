'use client';

import { BlueprintView, PreferredModel } from '@omniop/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { apiRequest, serverMessage } from '../../lib/api';
import { en } from '../../lib/i18n/en';

const Choice = z.object({ preferredModel: PreferredModel.nullable() });
const Changed = z.object({
  preferredModel: PreferredModel.nullable(),
  view: BlueprintView.nullable(),
});
const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

/**
 * "Use this model in my plan" for the model a finished run did best with. The plan gains an
 * option that uses it, shown first; the choice can be removed again. Says which model the plan
 * uses now when it is a different one, so choosing replaces it knowingly.
 */
export function UseInPlan({
  projectId,
  runId,
  model,
  onPlanChange,
  label,
  before,
}: {
  projectId: string;
  runId: string;
  model: { providerId: string; modelKey: string; displayName: string };
  onPlanChange?: (view: BlueprintView) => void;
  /** The button's words, when they are not "Use … in my plan". */
  label?: string;
  /** Something that must be saved first; an explanation when it could not be, which stops here. */
  before?: () => Promise<string | null>;
}) {
  const t = en.prooflab.runs.use;
  const url = `/v1/projects/${projectId}/prooflab/choice`;
  const [current, setCurrent] = useState<PreferredModel | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    void apiRequest(url, {}, Choice).then((result) => {
      setCurrent(result.ok ? result.data.preferredModel : null);
    });
  }, [url]);

  async function change(method: 'PUT' | 'DELETE') {
    setBusy(true);
    setStatus(method === 'PUT' ? t.working : t.removing);
    const refused = method === 'PUT' && before ? await before() : null;
    if (refused) {
      setBusy(false);
      setStatus(refused);
      return;
    }
    const result = await apiRequest(
      url,
      method === 'PUT'
        ? {
            method,
            json: { runId, providerId: model.providerId, modelKey: model.modelKey },
          }
        : { method },
      Changed,
    );
    setBusy(false);
    if (!result.ok) {
      setStatus(t.errors[result.code] ?? serverMessage(result) ?? t.errors.generic ?? '');
      return;
    }
    setCurrent(result.data.preferredModel);
    setStatus(method === 'PUT' ? t.done(model.displayName) : t.removed);
    if (result.data.view) onPlanChange?.(result.data.view);
  }

  if (current === undefined) return null;
  const isThis =
    current?.providerId === model.providerId &&
    current.modelKey === model.modelKey &&
    current.runId === runId;
  const button =
    'inline-flex min-h-11 items-center rounded-full px-5 text-sm disabled:cursor-not-allowed disabled:opacity-60';
  return (
    <div className="space-y-2 pt-2">
      {isThis ? (
        <>
          <p className="text-sm">{t.inPlan(model.displayName)}</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void change('DELETE')}
            className={`${button} border border-line-strong hover:bg-raised`}
          >
            {t.remove}
          </button>
        </>
      ) : (
        <>
          {current ? (
            <p className="text-muted text-sm">
              {t.replaces(current.displayName, day.format(new Date(current.testedAt)))}
            </p>
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => void change('PUT')}
            className={`${button} bg-accent font-medium text-on-accent`}
          >
            {label ?? t.button(model.displayName)}
          </button>
        </>
      )}
      <p role="status" className="text-muted text-sm">
        {status}
      </p>
    </div>
  );
}
