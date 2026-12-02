'use client';

import {
  type DisputeList,
  DisputeList as DisputeListSchema,
  RegistryRunList,
} from '@omniop/contracts';
import { useCallback, useEffect, useState } from 'react';
import type { z } from 'zod';
import { apiRequest } from '../../../lib/api';
import { en } from '../../../lib/i18n/en';
import { DisputesTable } from './disputes-table';
import { RunsTable } from './runs-table';

const card = 'rounded-2xl border border-line bg-surface p-5 sm:p-6';
const title = 'mb-2 font-medium text-lg tracking-[-0.02em]';

/** Registry health for admins: the latest run of each source and the disagreement queue. */
export function RegistryConsole() {
  const t = en.registry;
  const [runs, setRuns] = useState<z.infer<typeof RegistryRunList>['latest']>([]);
  const [disputes, setDisputes] = useState<z.infer<typeof DisputeList> | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const [runList, disputeList] = await Promise.all([
      apiRequest('/v1/admin/registry/runs', {}, RegistryRunList),
      apiRequest('/v1/admin/registry/disputes?limit=50', {}, DisputeListSchema),
    ]);
    setFailed(!runList.ok || !disputeList.ok);
    if (runList.ok) setRuns(runList.data.latest);
    if (disputeList.ok) setDisputes(disputeList.data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      {failed ? (
        <p role="alert" className="text-danger-fg text-sm">
          {t.loadFailed}
        </p>
      ) : null}
      <section aria-labelledby="registry-runs" className={card}>
        <h2 id="registry-runs" className={`${title} mb-4`}>
          {t.runs.title}
        </h2>
        <RunsTable runs={runs} />
      </section>
      <section aria-labelledby="registry-disputes" className={card}>
        <h2 id="registry-disputes" className={title}>
          {t.disputes.title}
        </h2>
        <p className="mb-4 max-w-prose text-muted text-sm">{t.disputes.lede}</p>
        <p aria-live="polite" className="mb-2 text-sm empty:hidden">
          {notice}
        </p>
        {disputes ? (
          <DisputesTable
            disputes={disputes.disputes}
            total={disputes.total}
            onResolved={() => {
              setNotice(t.disputes.resolved);
              void load();
            }}
          />
        ) : null}
      </section>
    </div>
  );
}
