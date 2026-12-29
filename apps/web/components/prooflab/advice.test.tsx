import type { ProofResult, ProofRun, TaskSet } from '@omniop/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { FixWrongAnswers, wrongCases } from './advice';

const t = en.prooflab.runs.advice;
const PROJECT = '6f1c2d1e-0000-4000-8000-0000000000f1';
const RUN = '6f1c2d1e-0000-4000-8000-0000000000e1';
const adviser = { providerId: 'google', modelKey: 'flash', displayName: 'Gemini Flash' };

afterEach(() => vi.unstubAllGlobals());

const result = (caseId: string, over: Partial<ProofResult> = {}): ProofResult => ({
  id: crypto.randomUUID(),
  caseId,
  providerId: 'google',
  modelKey: 'flash',
  status: 'done',
  output: 'x',
  autoPass: true,
  reason: '',
  humanPass: null,
  latencyMs: 1,
  inputTokens: 1,
  outputTokens: 1,
  costUsd: '0.000001000',
  attempts: 1,
  errorKind: null,
  ...over,
});
const saved: TaskSet = {
  instructions: 'Answer briefly.',
  maxOutputTokens: 256,
  cases: ['a', 'b', 'c'].map((id) => ({ id, input: id, expected: { kind: 'review' as const } })),
};
const run = {
  id: RUN,
  finishedAt: '2026-12-22T10:00:00.000Z',
  cases: saved.cases,
  results: [
    result('a', { autoPass: false }),
    result('b', { autoPass: null }),
    result('c', { autoPass: true, humanPass: false }),
  ],
} as unknown as ProofRun;

describe('wrongCases', () => {
  it('counts answers marked wrong, by the check or by the person, but not ones awaiting review', () => {
    expect(wrongCases(run)).toEqual(['a', 'c']);
  });
});

describe('FixWrongAnswers', () => {
  it('asks for a suggestion, lets the person edit it, saves it and re-runs only the wrong examples', async () => {
    const api = stubFetch({
      [`POST /api/v1/projects/${PROJECT}/prooflab/runs/${RUN}/advice`]: {
        status: 200,
        body: {
          instructions: 'Answer in one sentence.',
          why: 'Answers were too long.',
          displayName: 'Gemini Flash',
          costUsd: '0.000120000',
          shown: 2,
        },
      },
      [`PUT /api/v1/projects/${PROJECT}/prooflab/set`]: {
        status: 200,
        body: { taskSet: { ...saved, instructions: 'Answer in one sentence. Be kind.' } },
      },
    });
    const onSaved = vi.fn();
    const onRerun = vi.fn();
    render(
      <FixWrongAnswers
        projectId={PROJECT}
        run={run}
        adviser={adviser}
        saved={saved}
        onSaved={onSaved}
        onRerun={onRerun}
      />,
    );
    expect(screen.getByText(t.lede(2, 3))).toBeTruthy();
    expect(screen.getByText(t.how('Gemini Flash', 'Google Gemini'))).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: t.ask }));
    expect(api.calls[0]?.body).toEqual({ providerId: 'google', modelKey: 'flash' });
    expect(await screen.findByText('Answers were too long.')).toBeTruthy();
    expect(screen.getByText(t.cost('0.000120000', 2))).toBeTruthy();
    const field = screen.getByLabelText(t.field);
    await userEvent.type(field, ' Be kind.');
    await userEvent.click(screen.getByRole('button', { name: t.save(2) }));
    expect(api.calls.find((c) => c.method === 'PUT')?.body).toEqual({
      ...saved,
      instructions: 'Answer in one sentence. Be kind.',
    });
    expect(onSaved).toHaveBeenCalledWith({
      ...saved,
      instructions: 'Answer in one sentence. Be kind.',
    });
    expect(onRerun).toHaveBeenCalledWith(['a', 'c']);
  });

  it('re-runs the wrong examples as they are, and explains a failed suggestion plainly', async () => {
    stubFetch({
      [`POST /api/v1/projects/${PROJECT}/prooflab/runs/${RUN}/advice`]: {
        status: 502,
        body: { error: { code: 'advice_unusable', message: 'x', requestId: 'r' } },
      },
    });
    const onRerun = vi.fn();
    render(
      <FixWrongAnswers
        projectId={PROJECT}
        run={run}
        adviser={adviser}
        saved={saved}
        onSaved={() => undefined}
        onRerun={onRerun}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: t.ask }));
    expect(await screen.findByText(t.errors.advice_unusable as string)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: t.rerun(2) }));
    expect(onRerun).toHaveBeenCalledWith(['a', 'c']);
  });

  it('shows nothing when every answer was right', () => {
    const right = { ...run, results: [result('a'), result('b'), result('c')] } as ProofRun;
    const { container } = render(
      <FixWrongAnswers
        projectId={PROJECT}
        run={right}
        adviser={adviser}
        saved={saved}
        onSaved={() => undefined}
        onRerun={() => undefined}
      />,
    );
    expect(container.textContent).toBe('');
  });
});
