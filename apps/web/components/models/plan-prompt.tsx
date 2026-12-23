'use client';

import { en } from '../../lib/i18n/en';
import { useViewer } from '../viewer-provider';

/** From one model to a whole plan: what Omniop does beyond the catalogue. */
export function PlanPrompt() {
  const t = en.planPrompt;
  const viewer = useViewer();
  const signedIn = viewer.status === 'ready' && viewer.viewer !== null;
  return (
    <aside
      aria-label={t.title}
      className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <div className="min-w-0 flex-1 basis-72">
        <p className="font-medium">{t.title}</p>
        <p className="mt-1 text-muted text-sm">{t.text}</p>
      </div>
      <a
        href={signedIn ? '/projects' : '/'}
        className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-sm hover:bg-raised"
      >
        {t.action}
      </a>
    </aside>
  );
}
