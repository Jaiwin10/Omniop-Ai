'use client';

import type { ProofRun } from '@omniop/contracts';
import type { ReactNode } from 'react';
import { en } from '../../lib/i18n/en';
import { CheckIcon, CrossIcon, DashIcon } from '../icons';
import { outcomeOf } from './compare';

const t = en.prooflab.runs.board;
const id = (c: { providerId: string; modelKey: string }) => `${c.providerId}/${c.modelKey}`;

type Mark = ReturnType<typeof outcomeOf> | 'skipped';
const MARKS: Record<Mark, { glyph: ReactNode; className: string }> = {
  pass: { glyph: <CheckIcon />, className: 'border-accent bg-accent text-on-accent' },
  fail: { glyph: <CrossIcon />, className: 'border-line-strong' },
  review: { glyph: '?', className: 'border-line-strong border-dashed' },
  error: { glyph: '!', className: 'border-line-strong' },
  none: { glyph: '', className: 'border-line' },
  skipped: { glyph: <DashIcon />, className: 'border-line text-muted' },
};

const LEGEND = ['pass', 'fail', 'review', 'error', 'skipped'] as const;

const MarkBox = ({ mark }: { mark: Mark }) => (
  <span
    className={`flex size-6 items-center justify-center rounded-md border text-xs ${MARKS[mark].className}`}
  >
    {MARKS[mark].glyph}
  </span>
);

/**
 * Every model's row, one mark per example, filling in as the answers arrive. Each example goes to
 * every model in turn, so the rows grow together; the marks carry a symbol, never colour alone.
 */
export function Scoreboard({ run, usd }: { run: ProofRun; usd: (amount: string) => string }) {
  const running = run.finishedAt === null;
  const next =
    running && run.status === 'running'
      ? run.results.find((r) => r.status === 'pending')
      : undefined;
  const rows = run.models.map((m) => {
    const results = run.cases.map((c) =>
      run.results.find((r) => r.caseId === c.id && id(r) === id(m)),
    );
    const marks: Mark[] = results.map((r) =>
      !r ? 'none' : r.status === 'skipped' ? 'skipped' : outcomeOf(r),
    );
    const correct = marks.filter((m) => m === 'pass').length;
    const answered = marks.filter((m) => m !== 'none' && m !== 'skipped').length;
    const spent = results.reduce((sum, r) => sum + Number(r?.costUsd ?? 0), 0);
    return { model: m, marks, correct, answered, spent };
  });
  const leader = [...rows].sort((a, b) => b.correct - a.correct)[0];
  const tied = rows.filter((r) => r.correct === leader?.correct).length > 1;
  const nextModel = next ? run.models.find((m) => id(m) === id(next)) : undefined;
  const nextCase = next ? run.cases.findIndex((c) => c.id === next.caseId) + 1 : 0;

  return (
    <section aria-label={t.label} className="row space-y-3 text-sm">
      {running ? (
        // The step's status line already announces progress; this one is not repeated to readers.
        <p>
          {nextModel ? t.asking(nextModel.displayName, nextCase, run.cases.length) : t.stopping}
          {leader && leader.correct > 0 && !tied
            ? ` ${t.ahead(leader.model.displayName, leader.correct)}`
            : ''}
        </p>
      ) : null}
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={id(row.model)} className="space-y-1">
            <div className="flex flex-wrap justify-between gap-x-4">
              <span className="font-medium">{row.model.displayName}</span>
              <span className="text-muted">
                {t.tally(row.correct, row.answered, run.cases.length)} · {usd(row.spent.toFixed(9))}
              </span>
            </div>
            <ol aria-hidden="true" className="flex flex-wrap gap-1">
              {row.marks.map((mark, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: one fixed slot per example
                <li key={i} data-mark={mark}>
                  <MarkBox mark={mark} />
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ul>
      <ul aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-2 text-muted text-xs">
        {LEGEND.map((mark) => (
          <li key={mark} className="flex items-center gap-2">
            <MarkBox mark={mark} /> {t.legend[mark]}
          </li>
        ))}
      </ul>
    </section>
  );
}
