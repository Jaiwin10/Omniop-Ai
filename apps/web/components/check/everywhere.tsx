'use client';

import { useEffect, useState } from 'react';
import { en } from '../../lib/i18n/en';
import { CopyBlock } from '../copy-block';

const workflow = (url: string) => `name: Omniop check
on: pull_request
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: |
          curl -fsSLO ${url}
          node omniop-check.mjs`;

/** The same check in a terminal, a coding tool and GitHub, from this Omniop's own address. */
export function Everywhere({ withPlan }: { withPlan: boolean }) {
  const t = en.check.everywhere;
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const url = `${origin}/api/v1/omniop-check.mjs`;
  return (
    <details className="border-line border-t pt-2">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">
        {t.title}
      </summary>
      <div className="space-y-5 pt-3">
        <p className="max-w-prose text-muted text-sm">{t.lede}</p>
        <CopyBlock label={t.terminal} text={`curl -fsSLO ${url} && node omniop-check.mjs`} />
        <CopyBlock label={t.tool} text={t.toolText} />
        <CopyBlock label={t.github} text={workflow(url)} />
        <p className="max-w-prose text-muted text-sm">{withPlan ? t.planHere : t.plan}</p>
      </div>
    </details>
  );
}
