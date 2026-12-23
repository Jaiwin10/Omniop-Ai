'use client';

import { ModelList } from '@omniop/contracts';
import { useCallback, useEffect, useId, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { Filters } from './filters';
import { PlanPrompt } from './plan-prompt';
import { Results } from './results';

const PAGE = 25;
const MAX_COMPARE = 4;
const readParams = () => new URLSearchParams(window.location.search);
/** Where a plain visit starts: the newest models, once each, from the companies that made them. */
const START = 'directOnly=true&sort=release_date&dir=desc';

/** The model explorer: filters live in the URL, so a view can be shared and the back button works. */
export function Explorer() {
  const t = en.models;
  const id = useId();
  const [params, setParams] = useState<URLSearchParams | null>(null);
  const [data, setData] = useState<ModelList | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    if (!window.location.search) window.history.replaceState(null, '', `?${START}`);
    setParams(readParams());
    const onPop = () => setParams(readParams());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((next: URLSearchParams, replace = false) => {
    const search = next.toString();
    const url = `${window.location.pathname}${search ? `?${search}` : ''}`;
    if (replace) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
    setParams(new URLSearchParams(next));
  }, []);

  useEffect(() => {
    if (!params) return;
    let cancelled = false;
    const timer = window.setTimeout(
      async () => {
        const query = new URLSearchParams(params);
        query.set('limit', String(PAGE));
        const result = await apiRequest(`/v1/models?${query}`, {}, ModelList);
        if (cancelled) return;
        // A catalogue that does not know who made its models yet has no direct listings: the first
        // view then shows every seller instead of opening empty.
        if (result.ok && result.data.total === 0 && params.toString() === START) {
          const wider = new URLSearchParams(params);
          wider.delete('directOnly');
          navigate(wider, true);
          return;
        }
        setFailed(!result.ok);
        if (result.ok) setData(result.data);
      },
      params.get('q') ? 250 : 0,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [params, navigate]);

  const change = (key: string, value: string) => {
    const next = new URLSearchParams(params ?? undefined);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('offset');
    navigate(next, key === 'q');
  };

  const toggle = (model: string) => {
    if (selected.includes(model)) {
      setSelected(selected.filter((m) => m !== model));
      setNotice('');
    } else if (selected.length >= MAX_COMPARE) {
      setNotice(t.compareLimit);
    } else {
      setSelected([...selected, model]);
      setNotice('');
    }
  };

  if (!params) return null;
  const offset = Number(params.get('offset') ?? '0');
  const active = [...params.keys()].filter(
    (key) => !['sort', 'dir', 'offset'].includes(key),
  ).length;
  const total = data?.total ?? 0;
  const page = (to: number) => {
    const next = new URLSearchParams(params);
    if (to > 0) next.set('offset', String(to));
    else next.delete('offset');
    navigate(next);
  };
  const compareHref = `/models/compare?${selected.map((m) => `m=${encodeURIComponent(m)}`).join('&')}`;

  return (
    <div className="grid gap-8 lg:grid-cols-[16rem_1fr]">
      <aside aria-labelledby={`${id}-filters`}>
        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls={`${id}-filter-panel`}
          onClick={() => setFiltersOpen((open) => !open)}
          className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-sm lg:hidden"
        >
          {t.showFilters(active)}
        </button>
        <div
          id={`${id}-filter-panel`}
          className={`${filtersOpen ? 'block' : 'hidden'} mt-4 lg:mt-0 lg:block`}
        >
          <h2 id={`${id}-filters`} className="mb-3 font-medium text-lg">
            {t.filters.title}
          </h2>
          <Filters params={params} onChange={change} />
        </div>
      </aside>
      <section aria-labelledby={`${id}-results`} className="min-w-0 space-y-4">
        <h2 id={`${id}-results`} className="sr-only">
          {t.title}
        </h2>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="text-muted text-sm" aria-live="polite">
            {data && total > 0 ? t.showing(offset + 1, Math.min(offset + PAGE, total), total) : ''}
          </p>
          <div className="flex flex-wrap gap-3">
            <label className="space-y-1 text-sm">
              <span className="block font-medium">{t.filters.sort}</span>
              <select
                value={params.get('sort') ?? 'name'}
                onChange={(event) =>
                  change('sort', event.target.value === 'name' ? '' : event.target.value)
                }
                className="block min-h-11 rounded-xl border border-line-strong bg-surface px-3"
              >
                {Object.entries(t.filters.sorts).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="block font-medium">{t.filters.dir}</span>
              <select
                value={params.get('dir') ?? 'asc'}
                onChange={(event) =>
                  change('dir', event.target.value === 'asc' ? '' : event.target.value)
                }
                className="block min-h-11 rounded-xl border border-line-strong bg-surface px-3"
              >
                <option value="asc">{t.filters.asc(params.get('sort') ?? 'name')}</option>
                <option value="desc">{t.filters.desc(params.get('sort') ?? 'name')}</option>
              </select>
            </label>
          </div>
        </div>
        {failed ? (
          <p role="alert" className="text-danger-fg text-sm">
            {t.loadFailed}
          </p>
        ) : null}
        {data?.freeHidden ? (
          <p className="rounded-xl border border-line bg-raised px-4 py-3 text-sm">
            {t.freeHiddenNote(data.freeHidden)}
          </p>
        ) : null}
        {data?.hidden.map((h) => (
          <p key={h.field} className="rounded-xl border border-line bg-raised px-4 py-3 text-sm">
            {t.hiddenNote(h.count, t.fields[h.field] ?? h.field)}
          </p>
        ))}
        {data && data.models.length === 0 ? (
          <div className="rounded-2xl border border-line p-6 text-center">
            <p>{t.empty}</p>
            {params.get('directOnly') === 'true' ? (
              <button
                type="button"
                onClick={() => change('directOnly', '')}
                className="mt-3 mr-3 inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent text-sm"
              >
                {t.includeResellers}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => navigate(new URLSearchParams())}
              className="mt-3 inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-sm hover:bg-raised"
            >
              {t.clearFilters}
            </button>
          </div>
        ) : null}
        {data && data.models.length > 0 ? (
          <Results models={data.models} selected={selected} onToggle={toggle} />
        ) : null}
        {data && total > PAGE ? (
          <div className="flex justify-between gap-3">
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => page(Math.max(0, offset - PAGE))}
              className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-sm disabled:opacity-40"
            >
              {t.previous}
            </button>
            <button
              type="button"
              disabled={offset + PAGE >= total}
              onClick={() => page(offset + PAGE)}
              className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-sm disabled:opacity-40"
            >
              {t.next}
            </button>
          </div>
        ) : null}
        <PlanPrompt />
        <div className="sticky bottom-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
          <p role="status" className="text-muted text-sm">
            {notice || (selected.length < 2 ? t.compareHint : '')}
          </p>
          {selected.length >= 2 ? (
            <a
              href={compareHref}
              className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent text-sm"
            >
              {t.compareCount(selected.length)}
            </a>
          ) : null}
        </div>
      </section>
    </div>
  );
}
