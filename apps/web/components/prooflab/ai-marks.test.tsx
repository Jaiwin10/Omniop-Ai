import {
  ACCEPTED_SUGGESTION,
  type ProofResult,
  type ProofRun,
  type ProofRunBrief,
} from '@omniop/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { MoneyProvider } from '../money-provider';
import { AiMarks } from './ai-marks';
import { AtYourScale } from './at-scale';
import { TestHistory } from './history';

const t = en.prooflab.runs.judge;
const uuid = (n: number) => `6f1c2d1e-0000-4000-8000-${String(n).padStart(12, '0')}`;
/** Five open-ended answers from one model; marks are given per answer. */
const runOf = (marks: (boolean | null | 'accepted')[]): ProofRun =>
  ({
    id: uuid(900),
    finishedAt: '2026-12-24T10:00:05.000Z',
    models: [
      {
        providerId: 'google',
        modelKey: 'flash',
        displayName: 'Flash',
        inputPerM: '1',
        outputPerM: '1',
      },
    ],
    cases: marks.map((_, i) => ({ id: `c${i}`, input: `Ask ${i}`, expected: { kind: 'review' } })),
    results: marks.map((mark, i) => ({
      id: uuid(i),
      caseId: `c${i}`,
      providerId: 'google',
      modelKey: 'flash',
      status: 'done',
      output: `Answer text ${i}`,
      autoPass: null,
      humanPass: mark === 'accepted' ? true : mark,
      reason: mark === 'accepted' ? ACCEPTED_SUGGESTION : 'Needs your review',
    })) as ProofResult[],
  }) as unknown as ProofRun;

const answerWith = (agreed: number) => {
  const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    Response.json({
      displayName: 'Flash',
      costUsd: '0.000200000',
      compared: 3,
      agreed,
      suggestions: [
        { resultId: uuid(3), pass: true, why: 'It says sorry.' },
        { resultId: uuid(4), pass: false, why: 'No refund date.' },
      ],
    }),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());

async function askFor(run: ProofRun, onAccept = vi.fn(async () => {})) {
  const view = render(<AiMarks projectId="p1" run={run} onAccept={onAccept} />);
  await userEvent.type(screen.getByLabelText(t.criteria), 'Says sorry');
  await userEvent.click(screen.getByRole('button', { name: t.ask }));
  return { onAccept, view };
}

describe('AiMarks', () => {
  it('asks the person to mark three answers first; accepted suggestions do not count', () => {
    render(
      <AiMarks
        projectId="p1"
        run={runOf([true, false, 'accepted', null, null])}
        onAccept={vi.fn()}
      />,
    );
    expect(screen.getByText(t.markFirst(2, 3))).toBeTruthy();
    expect(screen.queryByRole('button', { name: t.ask })).toBeNull();
  });

  it('stays away when nothing is left to mark, or marking three would finish the job', () => {
    const { container, rerender } = render(
      <AiMarks projectId="p1" run={runOf([true, true, true, true])} onAccept={vi.fn()} />,
    );
    expect(container.textContent).toBe('');
    rerender(<AiMarks projectId="p1" run={runOf([null, null, null])} onAccept={vi.fn()} />);
    expect(container.textContent).toBe('');
  });

  it('shows how often the AI agreed, and counts nothing until it is accepted', async () => {
    const fetch = answerWith(3);
    const { onAccept } = await askFor(runOf([true, true, false, null, null]));
    expect(await screen.findByText(t.agreed('Flash', 3, 3))).toBeTruthy();
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({
      providerId: 'google',
      modelKey: 'flash',
      criteria: 'Says sorry',
    });
    expect(screen.getByText('No refund date.', { exact: false })).toBeTruthy();
    expect(onAccept).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: t.acceptAll(2) }));
    expect(onAccept).toHaveBeenCalledWith([
      { resultId: uuid(3), pass: true },
      { resultId: uuid(4), pass: false },
    ]);
  });

  it('does not offer to accept everything when the AI often disagrees with the person', async () => {
    answerWith(1);
    const { onAccept } = await askFor(runOf([true, true, false, null, null]));
    expect(await screen.findByText(t.distrusted, { exact: false })).toBeTruthy();
    expect(screen.queryByRole('button', { name: t.acceptAll(2) })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: t.acceptFor('Flash', 5) }));
    expect(onAccept).toHaveBeenCalledWith([{ resultId: uuid(4), pass: false }]);
  });

  it('drops a suggestion once the person marks that answer themselves', async () => {
    answerWith(3);
    const { view } = await askFor(runOf([true, true, false, null, null]));
    await screen.findByText(t.of('Flash', 4));
    view.rerender(
      <AiMarks projectId="p1" run={runOf([true, true, false, false, null])} onAccept={vi.fn()} />,
    );
    expect(screen.queryByText(t.of('Flash', 4))).toBeNull();
    expect(screen.getByText(t.of('Flash', 5))).toBeTruthy();
  });
});

describe('TestHistory', () => {
  const brief = (n: number, passed: number): ProofRunBrief => ({
    id: uuid(n),
    status: 'done',
    spentUsd: '0.001',
    createdAt: `2026-12-2${n}T10:00:00.000Z`,
    cases: 5,
    models: [
      { providerId: 'google', modelKey: 'flash', displayName: 'Flash', passed, needsReview: 0 },
    ],
  });

  it('lists each test with its scores and opens an earlier one', async () => {
    const onShow = vi.fn();
    render(<TestHistory runs={[brief(2, 5), brief(1, 3)]} shownId={uuid(2)} onShow={onShow} />);
    const h = en.prooflab.runs.history;
    await userEvent.click(screen.getByText(h.title(2)));
    expect(screen.getByText(h.score('Flash', 5, 5, 0))).toBeTruthy();
    expect(screen.getByText(h.score('Flash', 3, 5, 0))).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /^Open the test of/ }));
    expect(onShow).toHaveBeenCalledWith(uuid(1));
  });

  it('is not shown for a single test', () => {
    const { container } = render(
      <TestHistory runs={[brief(1, 3)]} shownId={uuid(1)} onShow={vi.fn()} />,
    );
    expect(container.textContent).toBe('');
  });
});

describe('monthly costs in the person’s currency', () => {
  it('follows the plan’s currency and says which rate was used', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          rates: {
            base: 'USD',
            date: '2026-12-23',
            source: 'European Central Bank',
            sourceUrl: 'https://www.ecb.europa.eu/',
            perUsd: { USD: '1', INR: '90', EUR: '0.85', GBP: '0.75' },
          },
        }),
      ),
    );
    const flash = {
      providerId: 'google',
      modelKey: 'flash',
      displayName: 'Flash',
      cases: 1,
      passed: 1,
    } as ProofRun['summary'][number];
    const run = {
      summary: [flash],
      results: [
        {
          providerId: 'google',
          modelKey: 'flash',
          status: 'done',
          autoPass: true,
          humanPass: null,
          costUsd: '0.000100000',
        },
      ],
    } as unknown as ProofRun;
    render(
      <MoneyProvider budget="INR">
        <AtYourScale run={run} assumptions={[]} best={flash} />
      </MoneyProvider>,
    );
    // 10,000 uses at USD 0.0001 is USD 1 a month: INR 90 at the stubbed rate.
    await waitFor(() => expect(screen.getByRole('table').textContent).toContain('INR 90.00'));
    expect(screen.getByText(/European Central Bank/)).toBeTruthy();
  });
});
