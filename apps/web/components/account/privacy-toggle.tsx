'use client';

import { PrivacySettings } from '@omniop/contracts';
import { useId, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';

/** Learning from usage: off unless the person turns it on. Shows what was actually saved. */
export function PrivacyToggle({ initial }: { initial: boolean }) {
  const t = en.account.privacy;
  const id = useId();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function toggle() {
    const next = !on;
    setOn(next);
    setBusy(true);
    setFailed(false);
    const result = await apiRequest(
      '/v1/me/privacy',
      { method: 'PATCH', json: { usageLearning: next } },
      PrivacySettings,
    );
    setBusy(false);
    if (!result.ok) {
      setOn(!next);
      setFailed(true);
      return;
    }
    setOn(result.data.usageLearning);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-6">
        <div>
          <p id={`${id}-label`} className="font-medium text-fg">
            {t.usageLearning}
          </p>
          <p id={`${id}-help`} className="mt-1 text-muted text-sm">
            {t.usageLearningHelp}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-help`}
          disabled={busy}
          onClick={() => void toggle()}
          className="grid h-11 w-16 shrink-0 place-items-center rounded-full disabled:opacity-70"
        >
          <span
            aria-hidden="true"
            className={`relative block h-7 w-12 rounded-full border transition-colors duration-150 ${
              on ? 'border-accent bg-accent' : 'border-line-strong bg-raised'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 block size-5.5 rounded-full shadow-sm motion-safe:transition-transform motion-safe:duration-150 ${
                on ? 'translate-x-5 bg-on-accent' : 'bg-fg'
              }`}
            />
          </span>
        </button>
      </div>
      {failed ? (
        <p role="alert" className="text-danger-fg text-sm">
          {t.saveFailed}
        </p>
      ) : null}
    </div>
  );
}
