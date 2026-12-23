'use client';

import { useState } from 'react';
import { en } from '../lib/i18n/en';
import { useRecheckViewer, useViewer } from './viewer-provider';

/**
 * Shown on every page while Omniop's service does not answer (KI-115): what is paused and that it
 * comes back by itself. The page underneath stays usable. The live region is always in the page,
 * because screen readers announce text added to one, not a region that arrives with its text.
 */
export function ServiceNotice() {
  const viewer = useViewer();
  const recheck = useRecheckViewer();
  const [checking, setChecking] = useState(false);
  const away = viewer.status === 'ready' && viewer.away === true;
  return (
    <div aria-live="polite" data-service-notice className="relative z-30 print:hidden">
      {away ? (
        <div className="mx-auto mt-2 flex w-[calc(100%-2.5rem)] max-w-3xl flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-2xl border border-line-strong bg-surface px-5 py-3 text-sm">
          <p className="min-w-0 flex-1 basis-72">{en.service.away}</p>
          <button
            type="button"
            disabled={checking}
            onClick={async () => {
              setChecking(true);
              await recheck();
              setChecking(false);
            }}
            className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 font-medium hover:bg-raised disabled:opacity-60"
          >
            {checking ? en.service.checking : en.service.check}
          </button>
        </div>
      ) : null}
    </div>
  );
}
