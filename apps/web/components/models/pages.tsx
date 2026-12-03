'use client';

import { ModelComparison, ModelDetail } from '@omniop/contracts';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { Compare } from './compare';
import { DetailView } from './detail';
import { modelHref } from './format';

/** Loads one model's facts and history. */
export function ModelPage({ provider, model }: { provider: string; model: string }) {
  const [state, setState] = useState<{ detail: ModelDetail } | { missing: true } | null>(null);
  useEffect(() => {
    void apiRequest(`/v1${modelHref(provider, model)}`, {}, ModelDetail).then((result) =>
      setState(result.ok ? { detail: result.data } : { missing: true }),
    );
  }, [provider, model]);
  if (!state) return null;
  if ('missing' in state) {
    return (
      <div className="space-y-3">
        <h1 className="font-medium text-3xl tracking-[-0.03em]">{en.models.title}</h1>
        <p className="text-muted">{en.models.notFound}</p>
        <a href="/models" className="inline-flex min-h-11 items-center underline">
          {en.models.back}
        </a>
      </div>
    );
  }
  return <DetailView detail={state.detail} />;
}

/** Loads the models named in `?m=provider/key` (two to four) and compares them. */
export function ComparePage() {
  const t = en.models;
  const [details, setDetails] = useState<ModelDetail[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const ids = new URLSearchParams(window.location.search).getAll('m');
    const query = ids.map((id) => `m=${encodeURIComponent(id)}`).join('&');
    void apiRequest(`/v1/models/compare?${query}`, {}, ModelComparison).then((result) => {
      if (result.ok) setDetails(result.data.models);
      else setFailed(true);
    });
  }, []);
  return (
    <div className="space-y-6">
      <div>
        <a
          href="/models"
          className="inline-flex min-h-11 items-center text-muted text-sm hover:underline"
        >
          ← {t.back}
        </a>
        <h1 className="font-medium text-3xl tracking-[-0.03em]">{t.compareTitle}</h1>
        <p className="mt-2 max-w-prose text-muted">{t.compareLede}</p>
      </div>
      {failed ? <p className="text-muted">{t.compareHint}</p> : null}
      {details ? <Compare details={details} /> : null}
    </div>
  );
}
