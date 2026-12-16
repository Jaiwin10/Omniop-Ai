import type { BlueprintView } from '@omniop/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { UseInPlan } from './use-in-plan';

const t = en.prooflab.runs.use;
const PROJECT = '6f1c2d1e-0000-4000-8000-0000000000f3';
const RUN = '6f1c2d1e-0000-4000-8000-0000000000e3';
const OTHER_RUN = '6f1c2d1e-0000-4000-8000-0000000000e4';
const URL = `/api/v1/projects/${PROJECT}/prooflab/choice`;
const model = {
  providerId: 'google',
  modelKey: 'gemini-3.6-flash',
  displayName: 'Gemini 3.6 Flash',
};
const chosen = (over: object = {}) => ({
  ...model,
  runId: RUN,
  passed: 5,
  total: 5,
  testedAt: '2026-12-15T10:00:00.000Z',
  chosenAt: '2026-12-15T10:05:00.000Z',
  ...over,
});
const view = {
  generation: 2,
  briefVersion: 1,
  briefChanged: false,
  createdAt: '2026-12-15T10:05:00.000Z',
  assumptions: [],
  options: [
    {
      id: '6f1c2d1e-0000-4000-8000-0000000000a3',
      profiles: ['tested'],
      title: 'Tested on your examples',
      criterion: 'The model you chose after testing it on your own examples in ProofLab.',
      choices: [],
      monthlyUsd: '0.000000000',
      rangeUsd: { low: '0.000000000', high: '0.000000000' },
      notes: [],
      graph: { nodes: [], edges: [] },
    },
  ],
} as BlueprintView;

afterEach(() => vi.unstubAllGlobals());

describe('UseInPlan', () => {
  it('puts the best model in the plan and hands the redesigned plan to the page', async () => {
    const api = stubFetch({
      [`GET ${URL}`]: { status: 200, body: { preferredModel: null } },
      [`PUT ${URL}`]: { status: 200, body: { preferredModel: chosen(), view } },
    });
    const onPlanChange = vi.fn();
    render(<UseInPlan projectId={PROJECT} runId={RUN} model={model} onPlanChange={onPlanChange} />);
    await userEvent.click(
      await screen.findByRole('button', { name: t.button('Gemini 3.6 Flash') }),
    );
    expect(await screen.findByText(t.done('Gemini 3.6 Flash'))).toBeTruthy();
    expect(api.calls.find((c) => c.method === 'PUT')?.body).toEqual({
      runId: RUN,
      providerId: 'google',
      modelKey: 'gemini-3.6-flash',
    });
    expect(onPlanChange).toHaveBeenCalledWith(view);
    // Now it offers to take it out again.
    expect(screen.getByText(t.inPlan('Gemini 3.6 Flash'))).toBeTruthy();
    expect(screen.getByRole('button', { name: t.remove })).toBeTruthy();
  });

  it('removes it from the plan', async () => {
    stubFetch({
      [`GET ${URL}`]: { status: 200, body: { preferredModel: chosen() } },
      [`DELETE ${URL}`]: { status: 200, body: { preferredModel: null, view } },
    });
    const onPlanChange = vi.fn();
    render(<UseInPlan projectId={PROJECT} runId={RUN} model={model} onPlanChange={onPlanChange} />);
    await userEvent.click(await screen.findByRole('button', { name: t.remove }));
    expect(await screen.findByText(t.removed)).toBeTruthy();
    expect(onPlanChange).toHaveBeenCalledWith(view);
    expect(screen.getByRole('button', { name: t.button('Gemini 3.6 Flash') })).toBeTruthy();
  });

  it('says which model the plan uses now when choosing would replace it', async () => {
    stubFetch({
      [`GET ${URL}`]: {
        status: 200,
        body: {
          preferredModel: chosen({
            runId: OTHER_RUN,
            providerId: 'openai',
            modelKey: 'gpt-5.4-mini',
            displayName: 'GPT-5.4 mini',
          }),
        },
      },
    });
    render(<UseInPlan projectId={PROJECT} runId={RUN} model={model} />);
    expect(await screen.findByText(t.replaces('GPT-5.4 mini', '15 Dec 2026'))).toBeTruthy();
  });

  it('explains a refusal in plain words', async () => {
    stubFetch({
      [`GET ${URL}`]: { status: 200, body: { preferredModel: null } },
      [`PUT ${URL}`]: {
        status: 409,
        body: { error: { code: 'quota_reached', message: 'x', requestId: 'r' } },
      },
    });
    render(<UseInPlan projectId={PROJECT} runId={RUN} model={model} />);
    await userEvent.click(
      await screen.findByRole('button', { name: t.button('Gemini 3.6 Flash') }),
    );
    expect(await screen.findByText(t.errors.quota_reached ?? '')).toBeTruthy();
  });
});
