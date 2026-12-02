import { getSystemStatus } from '../lib/system-status';

// Rendered per request: the status must reflect the API right now.
export const dynamic = 'force-dynamic';

export default async function Home() {
  const status = await getSystemStatus(
    fetch,
    process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000',
  );

  return (
    <main className="shell">
      <h1>Omniop AI</h1>
      <p className="tagline">The intelligence behind your AI stack.</p>
      <section aria-labelledby="status-heading">
        <h2 id="status-heading" className="status-label">
          Foundation build: internal status
        </h2>
        <p>API: {status.api}</p>
        <ul>
          {Object.entries(status.checks).map(([name, check]) => (
            <li key={name}>
              {name}: {check.status}
              {check.detail ? ` (${check.detail})` : ''}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
