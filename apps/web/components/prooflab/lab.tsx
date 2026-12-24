'use client';

import type { BlueprintView } from '@omniop/contracts';
import { useMemo, useState } from 'react';
import { en } from '../../lib/i18n/en';
import { Counter } from './counter/counter';
import { ProofLab } from './section';

type Mode = 'counter' | 'detailed';

/**
 * ProofLab's two ways to test. A product that talks with people opens on the counter; the others
 * open on the detailed test, whose checks suit extraction, sorting and the like. Both leave the
 * same kind of finished test.
 */
export function Lab({
  projectId,
  view,
  talks,
  onPlanChange,
}: {
  projectId: string;
  view: BlueprintView;
  /** The product answers people in words. */
  talks: boolean;
  onPlanChange?: (view: BlueprintView) => void;
}) {
  const t = en.prooflab.modes;
  const [mode, setMode] = useState<Mode>(talks ? 'counter' : 'detailed');
  const prefer = useMemo(
    () =>
      view.options
        .flatMap((o) => o.choices)
        .flatMap(({ model }) =>
          model ? [{ providerId: model.providerId, modelKey: model.modelKey }] : [],
        )
        .slice(0, 40),
    [view],
  );
  const change = onPlanChange ? { onPlanChange } : {};
  return (
    <div className="space-y-5">
      <fieldset className="inline-flex rounded-full border border-line-strong p-1">
        <legend className="sr-only">{t.label}</legend>
        {(['counter', 'detailed'] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm ${
              mode === m ? 'bg-accent font-medium text-on-accent' : 'hover:bg-raised'
            }`}
          >
            {t[m]}
          </button>
        ))}
      </fieldset>
      {mode === 'counter' ? (
        <div className="-mx-5 sm:-mx-6 -mb-5 sm:-mb-6 overflow-hidden rounded-b-2xl">
          <Counter
            projectId={projectId}
            assumptions={view.assumptions}
            prefer={prefer}
            onDetails={() => setMode('detailed')}
            {...change}
          />
        </div>
      ) : (
        <ProofLab projectId={projectId} view={view} {...change} />
      )}
    </div>
  );
}
