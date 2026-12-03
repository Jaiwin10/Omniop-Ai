'use client';

import type { BlueprintView } from '@omniop/contracts';
import { useCallback, useMemo, useState } from 'react';
import { CasesEditor } from './cases';
import { KeysPanel } from './keys';
import { type Candidate, RunPanel } from './runs';

/** Keys, examples and runs for the models in the project's architecture options. */
export function ProofLab({ projectId, view }: { projectId: string; view: BlueprintView }) {
  const [keyProviders, setKeyProviders] = useState<string[]>([]);
  const onKeys = useCallback((providers: string[]) => setKeyProviders(providers), []);
  const onSaved = useCallback(() => undefined, []);
  const candidates = useMemo(() => {
    const seen = new Map<string, Candidate>();
    for (const option of view.options) {
      for (const choice of option.choices) {
        if (!choice.model) continue;
        const { providerId, modelKey, displayName } = choice.model;
        seen.set(`${providerId}/${modelKey}`, { providerId, modelKey, displayName });
      }
    }
    return [...seen.values()];
  }, [view]);

  return (
    <div className="space-y-8">
      <KeysPanel onChange={onKeys} />
      <CasesEditor projectId={projectId} onSaved={onSaved} />
      <RunPanel projectId={projectId} candidates={candidates} keyProviders={keyProviders} />
    </div>
  );
}
