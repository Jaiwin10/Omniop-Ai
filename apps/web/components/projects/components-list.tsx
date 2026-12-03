import type { Component } from '@omniop/contracts';
import { en } from '../../lib/i18n/en';

const ORDER = ['ai_needed', 'ai_optional', 'no_ai'] as const;

/** "Do I even need AI?": the project's parts grouped by verdict, each with its reason and options. */
export function ComponentsList({ components }: { components: Component[] }) {
  const t = en.projects;
  return (
    <div className="space-y-6">
      {ORDER.map((verdict) => {
        const group = components.filter((c) => c.verdict === verdict);
        if (group.length === 0) return null;
        return (
          <section key={verdict} aria-labelledby={`verdict-${verdict}`}>
            <h3 id={`verdict-${verdict}`} className="mb-2 font-medium">
              {t.verdicts[verdict]}
            </h3>
            <ul className="space-y-3">
              {group.map((c) => (
                <li key={c.id} className="rounded-xl border border-line bg-surface p-4">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-muted text-sm">{c.purpose}</p>
                  <p className="mt-2 text-sm">{c.reason}</p>
                  <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-muted text-xs">{t.withoutAi}</dt>
                      <dd>{c.nonAiOption}</dd>
                    </div>
                    {c.aiOption ? (
                      <div>
                        <dt className="text-muted text-xs">{t.withAi}</dt>
                        <dd>{c.aiOption}</dd>
                      </div>
                    ) : null}
                  </dl>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
