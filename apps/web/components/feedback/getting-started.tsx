import { en } from '../../lib/i18n/en';

/** The first-run guide on the projects page: what Omniop does, in the order people use it. */
export function GettingStarted() {
  const t = en.onboarding;
  return (
    <section aria-labelledby="getting-started">
      <h2 id="getting-started" className="part-title mb-4">
        {t.title}
      </h2>
      <ol>
        {t.steps.map((step) => (
          <li
            key={step.title}
            className="row grid gap-x-8 gap-y-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
          >
            <span className="font-medium">{step.title}</span>
            <span className="text-muted">{step.body}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
