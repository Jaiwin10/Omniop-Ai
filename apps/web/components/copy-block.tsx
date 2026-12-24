'use client';

import { useState } from 'react';
import { en } from '../lib/i18n/en';

/** Text to paste elsewhere, with a button that copies it. */
export function CopyBlock({ label, text }: { label: string; text: string }) {
  const t = en.copy;
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2">
      <p className="font-medium text-sm">{label}</p>
      <div className="flex flex-wrap items-start gap-3">
        <pre
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be reachable by keyboard
          tabIndex={0}
          className="min-w-0 max-w-full flex-1 basis-72 overflow-x-auto rounded-lg bg-raised p-3 font-mono text-sm"
        >
          {text}
        </pre>
        <button
          type="button"
          aria-label={`${t.copy}: ${label}`}
          onClick={() =>
            void navigator.clipboard.writeText(text).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
          className="btn btn-plain shrink-0"
        >
          {copied ? t.copied : t.copy}
        </button>
      </div>
    </div>
  );
}
