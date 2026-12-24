'use client';

import type { BlueprintOption } from '@omniop/contracts';
import { en } from '../../lib/i18n/en';
import { modelHref } from '../models/format';
import { useMoney } from '../money-provider';

/** Each part of the project, what this option uses for it, why, and its monthly estimate. */
export function DecisionTable({ option }: { option: BlueprintOption }) {
  const t = en.blueprint;
  const { show } = useMoney();
  return (
    <div className="divide-y divide-line">
      {option.choices.map((c) => (
        <div
          key={c.componentId}
          className="grid gap-1 py-3 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_minmax(0,8rem)] sm:gap-4"
        >
          <p className="font-medium">{c.componentName}</p>
          <div className="min-w-0 text-sm">
            {c.model ? (
              <a
                href={modelHref(c.model.providerId, c.model.modelKey)}
                className="inline-flex items-center font-medium underline-offset-4 hover:underline pointer-coarse:min-h-11"
              >
                {c.model.displayName}
                <span className="ml-1 text-muted">· {c.model.providerId}</span>
              </a>
            ) : (
              <p className="font-medium">{c.kind === 'gap' ? t.gap : t.conventional}</p>
            )}
            <p className="text-muted">{c.why}</p>
            {c.model?.stale ? <p className="text-muted">{t.stale}</p> : null}
          </div>
          <p className="text-sm sm:text-right">
            {c.monthlyUsd ? (
              <>
                {show(c.monthlyUsd)} <span className="text-muted">{t.estimate}</span>
              </>
            ) : (
              <span className="text-muted">{c.kind === 'gap' ? t.notEstimated : t.noAiSpend}</span>
            )}
          </p>
        </div>
      ))}
    </div>
  );
}
