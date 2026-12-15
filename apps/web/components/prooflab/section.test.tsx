import type { BlueprintView, ProofRun } from '@omniop/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { ProofLab } from './section';

const t = en.prooflab;
const PROJECT = '6f1c2d1e-0000-4000-8000-0000000000f2';
const RUN = '6f1c2d1e-0000-4000-8000-0000000000e2';
const view = { options: [] } as unknown as BlueprintView;
const set = {
  instructions: '',
  maxOutputTokens: 512,
  cases: [{ id: 'a', input: 'Capital of France?', expected: { kind: 'exact', value: 'Paris' } }],
};
const run: ProofRun = {
  id: RUN,
  projectId: PROJECT,
  status: 'done',
  stopReason: null,
  spendLimitUsd: '1.000000000',
  worstCaseUsd: '0.001000000',
  spentUsd: '0.000100000',
  models: [
    {
      providerId: 'openai',
      modelKey: 'gpt-4.1',
      displayName: 'GPT-4.1',
      inputPerM: '2',
      outputPerM: '8',
    },
  ],
  cases: set.cases as ProofRun['cases'],
  createdAt: '2026-12-15T10:00:00.000Z',
  finishedAt: '2026-12-15T10:00:01.000Z',
  results: [],
  summary: [],
} as unknown as ProofRun;

function routes(opts: { keys: string[]; examples: boolean; run: boolean }) {
  return {
    'GET /api/v1/prooflab/keys': {
      status: 200,
      body: {
        canAdd: true,
        keys: opts.keys.map((providerId) => ({
          providerId,
          label: `${providerId} key`,
          createdAt: '2026-12-15T10:00:00.000Z',
          lastUsedAt: null,
        })),
      },
    },
    'GET /api/v1/prooflab/models': { status: 200, body: { models: [] } },
    [`GET /api/v1/projects/${PROJECT}/prooflab/set`]: {
      status: 200,
      body: { taskSet: opts.examples ? set : null },
    },
    [`GET /api/v1/projects/${PROJECT}/prooflab/runs`]: {
      status: 200,
      body: { runs: opts.run ? [{ id: RUN }] : [] },
    },
    [`GET /api/v1/projects/${PROJECT}/prooflab/runs/${RUN}`]: { status: 200, body: run },
  };
}

const steps = () => screen.getByRole('navigation', { name: t.steps.label });
const stepButton = (name: string) =>
  within(steps()).getByRole('button', { name: new RegExp(`^${name}`) });

afterEach(() => vi.unstubAllGlobals());

describe('ProofLab steps', () => {
  it('starts a new person on the key step, with later steps locked', async () => {
    stubFetch(routes({ keys: [], examples: false, run: false }));
    render(<ProofLab projectId={PROJECT} view={view} />);
    expect(await screen.findByText(t.steps.of(1, 4))).toBeTruthy();
    expect(stepButton('Key').getAttribute('aria-current')).toBe('step');
    expect((stepButton('Examples') as HTMLButtonElement).disabled).toBe(true);
    expect((stepButton('Results') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: t.steps.next }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('moves on to examples by itself once the first key is saved', async () => {
    stubFetch({
      ...routes({ keys: [], examples: false, run: false }),
      'PUT /api/v1/prooflab/keys/openai': {
        status: 200,
        body: { providerId: 'openai', label: 'OpenAI key' },
      },
    });
    render(<ProofLab projectId={PROJECT} view={view} />);
    await userEvent.selectOptions(await screen.findByLabelText(t.keys.provider), 'openai');
    await userEvent.type(screen.getByLabelText(t.keys.key), 'sk-test-never-shown-123456');
    await userEvent.click(screen.getByRole('button', { name: t.keys.save }));
    expect(await screen.findByText(t.steps.of(2, 4))).toBeTruthy();
    expect(stepButton('Examples').getAttribute('aria-current')).toBe('step');
    expect(document.activeElement?.textContent).toBe(t.steps.of(2, 4));
  });

  it('opens on the models step when a key and examples are saved but nothing has run', async () => {
    stubFetch(routes({ keys: ['openai'], examples: true, run: false }));
    render(<ProofLab projectId={PROJECT} view={view} />);
    expect(await screen.findByText(t.steps.of(3, 4))).toBeTruthy();
    expect(screen.getByText(t.steps.modelsLede)).toBeTruthy();
    expect((stepButton('Results') as HTMLButtonElement).disabled).toBe(true);
  });

  it('opens on the results of the last run, and goes back to run again with its models ticked', async () => {
    stubFetch(routes({ keys: ['openai'], examples: true, run: true }));
    render(<ProofLab projectId={PROJECT} view={view} />);
    expect(await screen.findByText(t.steps.of(4, 4))).toBeTruthy();
    expect(screen.getByRole('heading', { name: t.runs.resultsTitle })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: t.steps.again }));
    expect(await screen.findByText(t.steps.of(3, 4))).toBeTruthy();
    const box = (await screen.findByRole('checkbox', { name: /GPT-4\.1/ })) as HTMLInputElement;
    expect(box.checked).toBe(true);
    // The examples step stays reachable to change them.
    await userEvent.click(stepButton('Examples'));
    expect(await screen.findByText(t.steps.of(2, 4))).toBeTruthy();
  });
});
