import type { Metadata } from 'next';
import { apiBaseUrl } from '../../lib/api-base';
import { en } from '../../lib/i18n/en';
import { getSystemStatus } from '../../lib/system-status';

export const metadata: Metadata = { title: en.status.title };

// Rendered per request: the status must reflect the API right now.
export const dynamic = 'force-dynamic';

export default async function StatusPage() {
  const status = await getSystemStatus(fetch, apiBaseUrl());
  const checks = Object.entries(status.checks);
  return (
    <section className="page" aria-labelledby="status-heading">
      <h1 id="status-heading" className="page-title">
        {en.status.title}
      </h1>
      <p className="page-lede">{en.status.api[status.api]}</p>
      {checks.length > 0 ? (
        <dl className="mt-10">
          {checks.map(([name, check]) => (
            <div key={name} className="row flex flex-wrap justify-between gap-x-6">
              <dt>{en.status.checks[name] ?? name}</dt>
              <dd className={check.status === 'pass' ? 'text-muted' : 'text-danger-fg'}>
                {en.status.results[check.status]}
                {check.detail ? ` (${check.detail})` : ''}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}
