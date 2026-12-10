'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { formatUsd } from '../../lib/money';

type Status = {
  uptimeSeconds: number;
  database: string;
  registry: { source: string; status: string; startedAt: string; finishedAt: string | null }[];
  watchCheckedAt: string | null;
  proofRunsRunning: number;
  openFeedback: number;
  aiUsdThisMonth: string;
  checks?: Record<string, { status: 'pass' | 'fail'; latencyMs?: number; detail?: string }>;
  keyVault?: 'configured' | 'missing';
  requests: {
    route: string;
    count: number;
    clientErrors: number;
    serverErrors: number;
    p95Ms: number;
  }[];
};
const when = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

/** Health and freshness at a glance: counts and dates only. */
export function SystemPanel() {
  const t = en.admin.system;
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    void apiRequest<Status>('/v1/admin/system').then((r) => r.ok && setStatus(r.data));
  }, []);
  if (!status) return null;

  return (
    <div className="space-y-4 text-sm">
      <ul className="space-y-1">
        <li className="font-medium">{status.database === 'ok' ? t.databaseOk : t.databaseDown}</li>
        <li>{t.uptime((status.uptimeSeconds / 3600).toFixed(1))}</li>
        {status.registry.map((r) => (
          <li key={r.source}>
            {t.registry(r.source, r.status, when.format(new Date(r.finishedAt ?? r.startedAt)))}
          </li>
        ))}
        <li>
          {status.watchCheckedAt
            ? t.watch(when.format(new Date(status.watchCheckedAt)))
            : t.watchNever}
        </li>
        <li>{t.runs(status.proofRunsRunning)}</li>
        <li>{t.openFeedback(status.openFeedback)}</li>
        <li>{t.spend(formatUsd(status.aiUsdThisMonth))}</li>
        {Object.entries(status.checks ?? {}).map(([name, check]) => (
          <li key={name}>{t.check(name, check.status === 'pass', check.detail)}</li>
        ))}
        {status.keyVault ? (
          <li className={status.keyVault === 'missing' ? 'font-medium' : undefined}>
            {status.keyVault === 'configured' ? t.keyVaultOk : t.keyVaultMissing}
          </li>
        ) : null}
      </ul>
      <div className="overflow-x-auto">
        <table aria-label={t.requests} className="w-full min-w-[32rem]">
          <thead>
            <tr className="border-line border-b text-left">
              <th scope="col" className="py-2 pr-3 font-medium">
                {t.route}
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                {t.count}
              </th>
              <th scope="col" className="py-2 pr-3 font-medium">
                {t.errors}
              </th>
              <th scope="col" className="py-2 font-medium">
                {t.p95}
              </th>
            </tr>
          </thead>
          <tbody>
            {status.requests.slice(0, 25).map((r) => (
              <tr key={r.route} className="border-line border-b">
                <td className="py-2 pr-3 font-mono text-xs">{r.route}</td>
                <td className="py-2 pr-3">{r.count}</td>
                <td className="py-2 pr-3">
                  {r.clientErrors} / {r.serverErrors}
                </td>
                <td className="py-2">{r.p95Ms} ms</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
