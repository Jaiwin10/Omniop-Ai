import type { ProofRun, TaskSet } from '@omniop/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { CasesEditor } from './cases';
import { KeysPanel } from './keys';
import { RunPanel } from './runs';

const t = en.prooflab;
const PROJECT = '6f1c2d1e-0000-4000-8000-0000000000f1';
const RUN = '6f1c2d1e-0000-4000-8000-0000000000e1';
const SECRET = 'sk-test-never-shown-123456';

afterEach(() => vi.unstubAllGlobals());

describe('KeysPanel', () => {
  it('sends a key once, clears it, and lists only the label', async () => {
    const api = stubFetch({
      'GET /api/v1/prooflab/keys': { status: 200, body: { keys: [], canAdd: true } },
      'PUT /api/v1/prooflab/keys/anthropic': {
        status: 200,
        body: { providerId: 'anthropic', label: 'Anthropic key' },
      },
    });
    const { container } = render(<KeysPanel onChange={() => undefined} />);
    await userEvent.selectOptions(await screen.findByLabelText(t.keys.provider), 'anthropic');
    const field = screen.getByLabelText(t.keys.key);
    expect(field.getAttribute('type')).toBe('password');
    await userEvent.type(field, SECRET);
    await userEvent.click(screen.getByRole('button', { name: t.keys.save }));
    expect(await screen.findByText('Anthropic key')).toBeTruthy();
    expect((screen.getByLabelText(t.keys.key) as HTMLInputElement).value).toBe('');
    expect(container.textContent).not.toContain(SECRET);
    expect(api.calls.find((c) => c.method === 'PUT')?.body).toEqual({ apiKey: SECRET });
  });

  it('keeps the next key typed while the last one is still being checked', async () => {
    let finish = () => undefined as void;
    const checked = new Promise<void>((resolve) => {
      finish = resolve;
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method !== 'PUT') return Response.json({ keys: [], canAdd: true });
        await checked;
        return Response.json({ providerId: 'google', label: 'Google Gemini key' });
      }),
    );
    render(<KeysPanel onChange={() => undefined} />);
    const field = (await screen.findByLabelText(t.keys.key)) as HTMLInputElement;
    const save = screen.getByRole('button', { name: t.keys.save });
    await userEvent.type(field, SECRET);
    await userEvent.click(save);
    // The key leaves the page as soon as it is sent.
    expect(field.value).toBe('');
    await userEvent.type(field, 'sk-test-the-next-key');
    finish();
    expect(await screen.findByText('Google Gemini key')).toBeTruthy();
    expect(field.value).toBe('sk-test-the-next-key');
    expect(save.hasAttribute('disabled')).toBe(false);
  });

  it('says when keys cannot be added on this server', async () => {
    stubFetch({ 'GET /api/v1/prooflab/keys': { status: 200, body: { keys: [], canAdd: false } } });
    render(<KeysPanel onChange={() => undefined} />);
    expect(await screen.findByText(t.keys.unavailable)).toBeTruthy();
  });
});

describe('CasesEditor', () => {
  it('drafts examples from the project for the person to correct, without saving them', async () => {
    const api = stubFetch({
      [`GET /api/v1/projects/${PROJECT}/prooflab/set`]: { status: 200, body: { taskSet: null } },
      [`POST /api/v1/projects/${PROJECT}/prooflab/set/draft`]: {
        status: 200,
        body: {
          taskSet: {
            instructions: 'Answer refund questions briefly.',
            maxOutputTokens: 512,
            cases: [
              {
                id: 'example-1',
                input: 'Can I return worn shoes?',
                expected: { kind: 'contains', all: ['30 days'], none: [] },
              },
              {
                id: 'example-2',
                input: 'Reply to an angry customer.',
                expected: { kind: 'review' },
              },
            ],
          },
        },
      },
    });
    render(<CasesEditor projectId={PROJECT} onSaved={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: t.cases.draft.button }));
    expect(await screen.findByText(t.cases.draft.done)).toBeTruthy();
    expect((screen.getByLabelText(t.cases.instructions) as HTMLTextAreaElement).value).toBe(
      'Answer refund questions briefly.',
    );
    expect((screen.getByLabelText(`${t.cases.input} 1`) as HTMLTextAreaElement).value).toBe(
      'Can I return worn shoes?',
    );
    expect((screen.getByLabelText(`${t.cases.mustInclude} 1`) as HTMLInputElement).value).toBe(
      '30 days',
    );
    expect((screen.getByLabelText(`${t.cases.check} 2`) as HTMLSelectElement).value).toBe('review');
    // The offer goes once there are examples, and nothing was saved.
    expect(screen.queryByRole('button', { name: t.cases.draft.button })).toBeNull();
    expect(api.calls.some((c) => c.method === 'PUT')).toBe(false);
  });

  it('says plainly when a draft could not be made', async () => {
    stubFetch({
      [`GET /api/v1/projects/${PROJECT}/prooflab/set`]: { status: 200, body: { taskSet: null } },
      [`POST /api/v1/projects/${PROJECT}/prooflab/set/draft`]: {
        status: 502,
        body: { error: { code: 'provider_failed' } },
      },
    });
    render(<CasesEditor projectId={PROJECT} onSaved={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: t.cases.draft.button }));
    expect(await screen.findByText(t.cases.draft.failed)).toBeTruthy();
  });

  it('saves examples with each kind of check', async () => {
    const api = stubFetch({
      [`GET /api/v1/projects/${PROJECT}/prooflab/set`]: { status: 200, body: { taskSet: null } },
      [`PUT /api/v1/projects/${PROJECT}/prooflab/set`]: { status: 200, body: { taskSet: {} } },
    });
    render(<CasesEditor projectId={PROJECT} onSaved={() => undefined} />);
    await userEvent.type(await screen.findByLabelText(t.cases.instructions), 'Answer briefly.');
    await userEvent.type(screen.getByLabelText(`${t.cases.input} 1`), 'Can I get a refund?');
    await userEvent.selectOptions(screen.getByLabelText(`${t.cases.check} 1`), 'contains');
    await userEvent.type(screen.getByLabelText(`${t.cases.mustInclude} 1`), 'refund, 14 days');
    await userEvent.click(screen.getByRole('button', { name: t.cases.add }));
    await userEvent.type(screen.getByLabelText(`${t.cases.input} 2`), 'Capital of France?');
    await userEvent.type(screen.getByLabelText(`${t.cases.expected} 2`), 'Paris');
    await userEvent.click(screen.getByRole('button', { name: t.cases.save }));
    const put = api.calls.find((c) => c.method === 'PUT');
    expect(put?.body).toEqual({
      instructions: 'Answer briefly.',
      maxOutputTokens: 512,
      cases: [
        {
          id: 'example-1',
          input: 'Can I get a refund?',
          expected: { kind: 'contains', all: ['refund', '14 days'], none: [] },
        },
        {
          id: 'example-2',
          input: 'Capital of France?',
          expected: { kind: 'exact', value: 'Paris' },
        },
      ],
    } satisfies TaskSet);
    expect(await screen.findByText(t.cases.saved)).toBeTruthy();
  });
});

const finishedRun: ProofRun = {
  id: RUN,
  projectId: PROJECT,
  status: 'done',
  stopReason: null,
  spendLimitUsd: '1.000000000',
  worstCaseUsd: '0.004000000',
  spentUsd: '0.001200000',
  models: [
    {
      providerId: 'anthropic',
      modelKey: 'claude-haiku-4-5',
      displayName: 'Claude Haiku 4.5',
      inputPerM: '1',
      outputPerM: '5',
    },
    {
      providerId: 'openai',
      modelKey: 'gpt-4.1',
      displayName: 'GPT-4.1',
      inputPerM: '2',
      outputPerM: '8',
    },
  ],
  cases: [
    { id: 'france', input: 'Capital of France?', expected: { kind: 'exact', value: 'Paris' } },
  ],
  createdAt: '2026-12-03T10:00:00.000Z',
  finishedAt: '2026-12-03T10:00:05.000Z',
  results: [
    {
      id: '6f1c2d1e-0000-4000-8000-0000000000c1',
      caseId: 'france',
      providerId: 'anthropic',
      modelKey: 'claude-haiku-4-5',
      status: 'done',
      output: '<b>Paris</b>',
      autoPass: false,
      reason: 'Does not match exactly',
      humanPass: null,
      latencyMs: 420,
      inputTokens: 20,
      outputTokens: 3,
      costUsd: '0.000035000',
      attempts: 1,
      errorKind: null,
    },
    {
      id: '6f1c2d1e-0000-4000-8000-0000000000c2',
      caseId: 'france',
      providerId: 'openai',
      modelKey: 'gpt-4.1',
      status: 'done',
      output: 'Paris',
      autoPass: true,
      reason: 'Matches exactly',
      humanPass: null,
      latencyMs: 380,
      inputTokens: 20,
      outputTokens: 1,
      costUsd: '0.000048000',
      attempts: 1,
      errorKind: null,
    },
  ],
  summary: [
    {
      providerId: 'anthropic',
      modelKey: 'claude-haiku-4-5',
      displayName: 'Claude Haiku 4.5',
      cases: 1,
      passed: 0,
      failed: 1,
      needsReview: 0,
      errors: 0,
      retries: 0,
      medianLatencyMs: 420,
      inputTokens: 20,
      outputTokens: 3,
      costUsd: '0.000035000',
      costPerSuccessUsd: null,
    },
    {
      providerId: 'openai',
      modelKey: 'gpt-4.1',
      displayName: 'GPT-4.1',
      cases: 1,
      passed: 1,
      failed: 0,
      needsReview: 0,
      errors: 0,
      retries: 0,
      medianLatencyMs: 380,
      inputTokens: 20,
      outputTokens: 1,
      costUsd: '0.000048000',
      costPerSuccessUsd: '0.000048000',
    },
  ],
};
const candidates = [
  { providerId: 'anthropic', modelKey: 'claude-haiku-4-5', displayName: 'Claude Haiku 4.5' },
  { providerId: 'openai', modelKey: 'gpt-4.1', displayName: 'GPT-4.1' },
  { providerId: 'deepseek', modelKey: 'deepseek-chat', displayName: 'DeepSeek Chat' },
];

describe('RunPanel', () => {
  it('asks before a large run, then shows measured results and cost per successful result', async () => {
    const base = `/api/v1/projects/${PROJECT}/prooflab/runs`;
    stubFetch({
      [`GET ${base}`]: { status: 200, body: { runs: [] } },
      'GET /api/v1/prooflab/models': {
        status: 200,
        body: {
          models: [
            { providerId: 'google', modelKey: 'gemini-2.5-pro', displayName: 'Gemini 2.5 Pro' },
            { providerId: 'openai', modelKey: 'gpt-4o-mini', displayName: 'GPT-4o mini' },
          ],
        },
      },
      [`POST ${base}`]: {
        status: 409,
        body: {
          error: { code: 'confirmation_required', message: 'Confirm', requestId: 'r' },
          plan: { calls: 24, worstCaseUsd: '0.620000000', needsConfirmation: true, problems: [] },
        },
      },
    });
    render(
      <RunPanel
        projectId={PROJECT}
        candidates={candidates}
        keyProviders={['anthropic', 'openai']}
      />,
    );
    // Models without an adapter or a key cannot be chosen.
    expect((await screen.findByLabelText(/DeepSeek Chat/)).hasAttribute('disabled')).toBe(true);
    // Other runnable models can be added; only providers with a key are offered.
    const more = await screen.findByLabelText(t.runs.addModel);
    expect(within(more).queryByText('Gemini 2.5 Pro')).toBeNull();
    await userEvent.selectOptions(more, 'openai/gpt-4o-mini');
    expect((screen.getByLabelText(/GPT-4o mini/) as HTMLInputElement).checked).toBe(true);
    await userEvent.click(screen.getByLabelText(/GPT-4o mini/));
    await userEvent.click(screen.getByLabelText(/Claude Haiku 4.5/));
    await userEvent.click(screen.getByLabelText(/GPT-4.1/));
    await userEvent.click(screen.getByRole('button', { name: t.runs.start }));
    expect(await screen.findByText(t.runs.confirmText('24', 'USD 0.62'))).toBeTruthy();

    const api = stubFetch({
      [`POST ${base}`]: { status: 202, body: finishedRun },
      [`GET ${base}/${RUN}`]: { status: 200, body: finishedRun },
      [`PATCH ${base}/${RUN}/results/6f1c2d1e-0000-4000-8000-0000000000c1`]: {
        status: 200,
        body: finishedRun,
      },
    });
    await userEvent.click(screen.getByRole('button', { name: t.runs.confirm }));
    const table = await screen.findByRole('table', { name: t.runs.summaryCaption });
    const gpt = within(table).getByRole('row', { name: /GPT-4.1/ });
    expect(gpt.textContent).toContain('1 of 1');
    expect(gpt.textContent).toContain('USD 0.000048');
    const haiku = within(table).getByRole('row', { name: /Claude Haiku/ });
    expect(haiku.textContent).toContain(t.runs.nonePassed);
    expect(screen.getByText(t.runs.measured)).toBeTruthy();
    // The plain verdict: the only model with a correct answer did best.
    expect(screen.getByText(t.runs.verdict.best('GPT-4.1', 1, 1, 'USD 0.000048'))).toBeTruthy();
    // Replies are shown as text, never as markup.
    expect(screen.getByText('<b>Paris</b>')).toBeTruthy();
    await userEvent.click(
      screen.getByRole('button', {
        name: t.runs.markFor(t.runs.markCorrect, 'Claude Haiku 4.5', 1),
      }),
    );
    expect(api.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ humanPass: true });
  });

  it('marks a re-run of some examples as partial, and offers a full run instead of the plan', async () => {
    const base = `/api/v1/projects/${PROJECT}/prooflab/runs`;
    const api = stubFetch({
      [`GET ${base}`]: { status: 200, body: { runs: [{ id: RUN }] } },
      [`GET ${base}/${RUN}`]: { status: 200, body: finishedRun },
      'GET /api/v1/prooflab/models': { status: 200, body: { models: [] } },
      [`POST ${base}`]: { status: 202, body: finishedRun },
    });
    const savedSet: TaskSet = {
      instructions: '',
      maxOutputTokens: 64,
      cases: [
        ...finishedRun.cases,
        { id: 'italy', input: 'Capital of Italy?', expected: { kind: 'exact', value: 'Rome' } },
      ],
    };
    render(
      <RunPanel
        projectId={PROJECT}
        candidates={candidates}
        keyProviders={['anthropic', 'openai']}
        part="results"
        savedSet={savedSet}
      />,
    );
    expect(await screen.findByText(t.runs.advice.partial(1, 2))).toBeTruthy();
    expect(screen.queryByRole('button', { name: /in my plan$/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: t.runs.advice.runAll }));
    expect(api.calls.find((c) => c.method === 'POST')?.body).toEqual({
      models: [
        { providerId: 'anthropic', modelKey: 'claude-haiku-4-5' },
        { providerId: 'openai', modelKey: 'gpt-4.1' },
      ],
      spendLimitUsd: '1.00',
      confirm: false,
    });
  });
});
