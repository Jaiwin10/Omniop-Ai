import type { ProofResult, ProofRun } from '@omniop/contracts';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { en } from '../../lib/i18n/en';
import { Scoreboard } from './scoreboard';

const t = en.prooflab.runs.board;
const usd = (amount: string) => `USD ${Number(amount)}`;
const model = (modelKey: string, displayName: string) => ({
  providerId: 'google',
  modelKey,
  displayName,
  inputPerM: '1',
  outputPerM: '1',
});
const result = (caseId: string, modelKey: string, over: Partial<ProofResult>): ProofResult => ({
  id: crypto.randomUUID(),
  caseId,
  providerId: 'google',
  modelKey,
  status: 'done',
  output: 'x',
  autoPass: true,
  reason: '',
  humanPass: null,
  latencyMs: 100,
  inputTokens: 1,
  outputTokens: 1,
  costUsd: '0.000100000',
  attempts: 1,
  errorKind: null,
  ...over,
});
const runOf = (results: ProofResult[], finished: boolean) =>
  ({
    status: finished ? 'done' : 'running',
    finishedAt: finished ? '2026-12-21T10:00:00.000Z' : null,
    models: [model('pro', 'Gemini Pro'), model('lite', 'Gemini Lite')],
    cases: ['a', 'b', 'c'].map((id) => ({ id, input: id, expected: { kind: 'review' } })),
    results,
  }) as unknown as ProofRun;
const pending = {
  status: 'pending' as const,
  output: null,
  autoPass: null,
  costUsd: '0.000000000',
};

describe('Scoreboard', () => {
  it('fills each model’s row as answers arrive, and says who is asked next and who is ahead', () => {
    const { container } = render(
      <Scoreboard
        usd={usd}
        run={runOf(
          [
            result('a', 'pro', {}),
            result('a', 'lite', { autoPass: false }),
            result('b', 'pro', {}),
            result('b', 'lite', pending),
            result('c', 'pro', pending),
            result('c', 'lite', pending),
          ],
          false,
        )}
      />,
    );
    const board = screen.getByRole('region', { name: t.label });
    expect(
      within(board).getByText(`${t.asking('Gemini Lite', 2, 3)} ${t.ahead('Gemini Pro', 2)}`),
    ).toBeTruthy();
    expect(within(board).getByText(`${t.tally(2, 2, 3)} · USD 0.0002`)).toBeTruthy();
    expect(within(board).getByText(`${t.tally(0, 1, 3)} · USD 0.0001`)).toBeTruthy();
    const marks = [...container.querySelectorAll('ol')].map((row) =>
      [...row.querySelectorAll('li')].map((li) => li.dataset.mark).join(' '),
    );
    expect(marks).toEqual(['pass pass none', 'fail none none']);
  });

  it('stays as an overview once the run ends, with errors and skipped examples marked', () => {
    render(
      <Scoreboard
        usd={usd}
        run={runOf(
          [
            result('a', 'pro', { status: 'failed', output: null, errorKind: 'timeout' }),
            result('a', 'lite', { autoPass: null }),
            result('b', 'pro', { status: 'skipped', output: null, costUsd: '0.000000000' }),
            result('b', 'lite', { humanPass: false }),
          ],
          true,
        )}
      />,
    );
    expect(screen.queryByText(/^Asking/)).toBeNull();
    expect(screen.getByText(`${t.tally(0, 1, 3)} · USD 0.0001`)).toBeTruthy();
    expect(screen.getByText(`${t.tally(0, 2, 3)} · USD 0.0002`)).toBeTruthy();
  });
});
