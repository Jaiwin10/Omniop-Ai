import type { Component } from '@omniop/contracts';
import { en } from '../../lib/i18n/en';

const ORDER = ['ai_needed', 'ai_optional', 'no_ai'] as const;

/** "Do I even need AI?": the project's parts grouped by verdict, each with its reason and options. */
export function ComponentsList({ components }: { components: Component[] }) {
  const t = en.projects;
  return (
    <div className="space-y-10">
      {ORDER.map((verdict) => {
        const group = components.filter((c) => c.verdict === verdict);
        if (group.length === 0) return null;
        return (
          <section key={verdict} aria-labelledby={`verdict-${verdict}`}>
            <h3 id={`verdict-${verdict}`} className="mb-3 font-medium text-lg">
              {t.verdicts[verdict]}
            </h3>
            <ul>
              {group.map((c) => (
                <li key={c.id} className="row">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-muted text-sm">{c.purpose}</p>
                  <p className="mt-2 max-w-[52ch] text-sm">{c.reason}</p>
                  <dl className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-muted">{t.withoutAi}</dt>
                      <dd>{c.nonAiOption}</dd>
                    </div>
                    {c.aiOption ? (
                      <div>
                        <dt className="text-muted">{t.withAi}</dt>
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
