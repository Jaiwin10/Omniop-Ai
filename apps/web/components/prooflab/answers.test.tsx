import type { Expectation, ProofResult, ProofRun } from '@omniop/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { Answers } from './answers';

const t = en.prooflab.runs;
const MODELS = ['haiku', 'mini'];
const usd = (amount: string) => `USD ${Number(amount)}`;

let next = 0;
function answer(caseId: string, modelKey: string, over: Partial<ProofResult> = {}): ProofResult {
  next += 1;
  return {
    id: `6f1c2d1e-0000-4000-8000-${String(next).padStart(12, '0')}`,
    caseId,
    providerId: 'openai',
    modelKey,
    status: 'done',
    output: `${modelKey} on ${caseId}`,
    autoPass: true,
    reason: 'Matches exactly',
    humanPass: null,
    latencyMs: 400,
    inputTokens: 1,
    outputTokens: 1,
    costUsd: '0.000010000',
    attempts: 1,
    errorKind: null,
    ...over,
  };
}

function runOf(
  cases: Record<string, Expectation>,
  results: ProofResult[],
  finishedAt: string | null = '2026-12-19T10:00:05.000Z',
): ProofRun {
  return {
    id: '6f1c2d1e-0000-4000-8000-0000000000e1',
    projectId: '6f1c2d1e-0000-4000-8000-0000000000f1',
    status: finishedAt ? 'done' : 'running',
    stopReason: null,
    spendLimitUsd: '1.000000000',
    worstCaseUsd: '0.004000000',
    spentUsd: '0.001200000',
    models: MODELS.map((modelKey) => ({
      providerId: 'openai',
      modelKey,
      displayName: modelKey.toUpperCase(),
      inputPerM: '1',
      outputPerM: '5',
    })),
    cases: Object.entries(cases).map(([id, expected]) => ({ id, input: `Ask ${id}`, expected })),
    createdAt: '2026-12-19T10:00:00.000Z',
    finishedAt,
    results,
    summary: [],
  };
}

const exact: Expectation = { kind: 'exact', value: 'Paris' };
const example = (n: number) =>
  screen.getByRole('heading', { name: t.example(n) }).closest('li') as HTMLElement;
const shown = () =>
  screen.getAllByRole('heading', { level: 5 }).map((heading) => heading.textContent);

describe('Answers', () => {
  it('puts every model’s answer under its example and what was expected, in the same order', () => {
    const run = runOf(
      {
        a: exact,
        b: { kind: 'contains', all: ['refund'], none: ['sorry'] },
        c: { kind: 'json', required: ['name'] },
      },
      [
        // The results arrive in another order than the models.
        answer('a', 'mini', { autoPass: false, reason: 'Does not match exactly' }),
        answer('a', 'haiku'),
        answer('b', 'haiku'),
        answer('b', 'mini', { status: 'failed', output: null, errorKind: 'timeout' }),
        answer('c', 'haiku', { output: '' }),
        answer('c', 'mini', { status: 'skipped', output: null }),
      ],
    );
    render(<Answers run={run} usd={usd} onReview={() => undefined} />);
    const first = within(example(1));
    expect(first.getByText('Ask a')).toBeTruthy();
    expect(first.getByText(t.expected.exact('Paris'))).toBeTruthy();
    expect(first.getAllByRole('heading', { level: 6 }).map((h) => h.textContent)).toEqual([
      'HAIKU',
      'MINI',
    ]);
    expect(first.getByText('haiku on a')).toBeTruthy();
    expect(first.getByText('Does not match exactly')).toBeTruthy();
    expect(first.getByText(t.correctOf(1, 2))).toBeTruthy();
    const second = within(example(2));
    expect(second.getByText('Must include: refund. Must not include: sorry.')).toBeTruthy();
    expect(second.getByText(t.failedCall('timeout'))).toBeTruthy();
    const third = within(example(3));
    expect(third.getByText(t.expected.json('name'))).toBeTruthy();
    expect(third.getByText(t.emptyAnswer)).toBeTruthy();
    expect(third.getByText(t.skipped)).toBeTruthy();
  });

  it('shows only the examples where models differ, under their own numbers', async () => {
    const wrong = { autoPass: false, reason: 'Does not match exactly' };
    const run = runOf({ same: exact, split: exact, error: exact, skipped: exact }, [
      answer('same', 'haiku', wrong),
      answer('same', 'mini', wrong),
      answer('split', 'haiku'),
      answer('split', 'mini', wrong),
      answer('error', 'haiku', { status: 'failed', output: null, errorKind: 'timeout' }),
      answer('error', 'mini'),
      answer('skipped', 'haiku'),
      answer('skipped', 'mini', { status: 'skipped', output: null }),
    ]);
    render(<Answers run={run} usd={usd} onReview={() => undefined} />);
    expect(screen.queryByRole('button', { name: /^Needs your review/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: t.filter.differ(2) }));
    expect(shown()).toEqual([t.example(2), t.example(3)]);
    await userEvent.click(screen.getByRole('button', { name: t.filter.all(4) }));
    expect(shown()).toHaveLength(4);
  });

  it('keeps an example in place while it is being marked', async () => {
    const waiting = { autoPass: null, reason: 'Needs your review' };
    const before = [
      answer('a', 'haiku', waiting),
      answer('a', 'mini'),
      answer('b', 'haiku'),
      answer('b', 'mini'),
    ];
    const cases = { a: { kind: 'review' } as const, b: exact };
    const onReview = vi.fn();
    const { rerender } = render(
      <Answers run={runOf(cases, before)} usd={usd} onReview={onReview} />,
    );
    await userEvent.click(screen.getByRole('button', { name: t.filter.review(1) }));
    expect(shown()).toEqual([t.example(1)]);
    const correct = () =>
      screen.getByRole('button', { name: t.markFor(t.markCorrect, 'HAIKU', 1) });
    await userEvent.click(correct());
    expect(onReview).toHaveBeenCalledWith(before[0]?.id, true);
    const after = before.map((r, i) => (i === 0 ? { ...r, humanPass: true } : r));
    rerender(<Answers run={runOf(cases, after)} usd={usd} onReview={onReview} />);
    expect(shown()).toEqual([t.example(1)]);
    expect(correct().getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(t.markedByYou)).toBeTruthy();
  });

  it('says an answer is on its way while the test runs, and offers no filters yet', () => {
    const run = runOf(
      { a: exact, b: exact },
      [
        answer('a', 'haiku'),
        answer('a', 'mini', { status: 'pending', output: null }),
        answer('b', 'haiku', { status: 'pending', output: null }),
        answer('b', 'mini', { status: 'pending', output: null }),
      ],
      null,
    );
    render(<Answers run={run} usd={usd} onReview={() => undefined} />);
    expect(screen.getAllByText(t.waiting)).toHaveLength(3);
    expect(screen.queryByText(t.skipped)).toBeNull();
    expect(screen.queryByRole('button', { name: /^All examples/ })).toBeNull();
  });
});
