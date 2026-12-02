import type { Metadata } from 'next';
import { en } from '../../lib/i18n/en';
import { getSystemStatus } from '../../lib/system-status';

export const metadata: Metadata = { title: en.status.title };

// Rendered per request: the status must reflect the API right now.
export const dynamic = 'force-dynamic';

export default async function StatusPage() {
  const status = await getSystemStatus(
    fetch,
    process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000',
  );
  return (
    <section className="mx-auto w-full max-w-xl px-5 py-16" aria-labelledby="status-heading">
      <h1 id="status-heading" className="font-medium text-3xl tracking-[-0.03em]">
        {en.status.title}
      </h1>
      <p className="mt-2 text-muted">{en.status.label}</p>
      <p className="mt-6">{en.status.api[status.api]}</p>
      <ul className="mt-2 text-muted">
        {Object.entries(status.checks).map(([name, check]) => (
          <li key={name}>
            {name}: {check.status}
            {check.detail ? ` (${check.detail})` : ''}
          </li>
        ))}
      </ul>
    </section>
  );
}
