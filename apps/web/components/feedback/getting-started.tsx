import { en } from '../../lib/i18n/en';

/** The first-run guide on the projects page: what Omniop does, in the order people use it. */
export function GettingStarted() {
  const t = en.onboarding;
  return (
    <section
      aria-labelledby="getting-started"
      className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <h2 id="getting-started" className="mb-3 font-medium text-lg">
        {t.title}
      </h2>
      <ol className="space-y-3">
        {t.steps.map((step, i) => (
          <li key={step.title} className="flex gap-3">
            <span
              aria-hidden="true"
              className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line-strong font-mono text-sm"
            >
              {i + 1}
            </span>
            <span>
              <span className="block font-medium">{step.title}</span>
              <span className="block text-muted text-sm">{step.body}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
