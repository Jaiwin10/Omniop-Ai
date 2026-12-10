'use client';

import { HandoffView } from '@omniop/contracts';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { Markdown } from './markdown';

/** The decision receipt on its own page, laid out for printing or saving as a PDF. */
export function Receipt({ projectId, handoffId }: { projectId: string; handoffId: string }) {
  const t = en.handoff;
  const [handoff, setHandoff] = useState<HandoffView | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    void apiRequest(`/v1/projects/${projectId}/handoffs/${handoffId}`, {}, HandoffView).then(
      (result) => {
        if (result.ok) setHandoff(result.data);
        else setMissing(true);
      },
    );
  }, [projectId, handoffId]);

  if (missing) return <p className="text-muted">{en.chat.notFound}</p>;
  const receipt = handoff?.files.find((f) => f.path === 'DECISION_RECEIPT.md');
  if (!receipt) return null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 print:hidden">
        <a
          href={`/projects/${projectId}`}
          className="inline-flex min-h-11 items-center text-muted text-sm hover:underline"
        >
          ← {t.back}
        </a>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent"
        >
          {t.print}
        </button>
      </div>
      <article className="max-w-3xl">
        <Markdown text={receipt.content} />
      </article>
    </div>
  );
}
