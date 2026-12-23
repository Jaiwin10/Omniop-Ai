'use client';

import { partsOf } from '@omniop/chronotwin';
import { type BlueprintView, type TwinInputs, TwinView } from '@omniop/contracts';
import { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { type OptionChoice, useOption } from '../../lib/use-option';
import { StressTest } from './stress-test';

/** The stress test of a project's chosen option, with its behaviours and limits kept for later. */
export function TwinSection({
  projectId,
  view,
  choice,
}: {
  projectId: string;
  view: BlueprintView;
  choice?: OptionChoice;
}) {
  const t = en.twin;
  const { option } = useOption(view, choice);
  const [loaded, setLoaded] = useState<TwinView | null>(null);
  const [failed, setFailed] = useState(false);
  const [inputs, setInputs] = useState<TwinInputs | null>(null);
  const [status, setStatus] = useState('');
  const options = useMemo(
    () => view.options.map((o) => ({ id: o.id, title: o.title, parts: partsOf(o) })),
    [view],
  );

  useEffect(() => {
    void apiRequest(`/v1/projects/${projectId}/twin`, {}, TwinView).then((result) => {
      if (!result.ok) return setFailed(true);
      setLoaded(result.data);
      setInputs(result.data.inputs);
    });
  }, [projectId]);

  if (failed) {
    return (
      <p role="alert" className="text-sm">
        {t.loadFailed}
      </p>
    );
  }
  const parts = options.find((o) => o.id === option?.id)?.parts;
  if (!loaded || !inputs || !option || !parts) return null;
  const people = Number(view.assumptions.find((a) => a.id === 'monthlyUsers')?.value ?? 0);

  async function save() {
    if (!inputs) return;
    const result = await apiRequest(
      `/v1/projects/${projectId}/twin`,
      { method: 'PUT', json: inputs },
      TwinView,
    );
    if (result.ok) setLoaded(result.data);
    setStatus(result.ok ? t.saved : t.saveFailed);
  }

  return (
    <StressTest
      parts={parts}
      usesPerPerson={loaded.usesPerPerson}
      people={people}
      inputs={inputs}
      onChange={(next) => {
        setInputs(next);
        setStatus('');
      }}
      budgetUsd={view.budget ? Number(view.budget.usd) : undefined}
      options={options}
      leftOut={option.choices.filter((c) => c.kind === 'gap').map((c) => c.componentName)}
    >
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void save()}
          className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent"
        >
          {t.save}
        </button>
        <p role="status" className="min-w-0 flex-1 basis-48 text-muted text-sm">
          {status || (loaded.saved ? t.savedBefore : t.saveHint)}
        </p>
      </div>
    </StressTest>
  );
}
