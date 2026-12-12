import type { BlueprintView } from '@omniop/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { DecisionTable } from './decision-table';
import { Diagram } from './diagram';
import { BlueprintSection } from './options';

const t = en.blueprint;
const PROJECT = '6f1c2d1e-0000-4000-8000-0000000000f1';
const OFFERING = '6f1c2d1e-0000-4000-8000-0000000000a1';

const option: BlueprintView['options'][number] = {
  id: '6f1c2d1e-0000-4000-8000-0000000000b1',
  profiles: ['cheapest', 'balanced'],
  title: 'Lowest cost',
  criterion: 'The lowest estimated monthly cost among models that meet every requirement.',
  choices: [
    {
      componentId: 'summarization',
      capability: 'summarization',
      componentName: 'Summaries',
      verdict: 'ai_needed',
      kind: 'model',
      model: {
        offeringId: OFFERING,
        providerId: 'deepseek',
        modelKey: 'deepseek-chat',
        displayName: 'DeepSeek Chat',
        inputPerM: '0.27',
        outputPerM: '1.10',
        stale: false,
      },
      why: 'Meets every requirement at USD 0.27 in and USD 1.10 out per million tokens.',
      callsPerMonth: 20000,
      tokensInPerCall: 2000,
      tokensOutPerCall: 300,
      monthlyUsd: '17.400000000',
    },
    {
      componentId: 'payments',
      capability: 'payments',
      componentName: 'Payments',
      verdict: 'no_ai',
      kind: 'conventional',
      model: null,
      why: 'A payment provider handles this; no AI is needed.',
      callsPerMonth: 0,
      tokensInPerCall: 0,
      tokensOutPerCall: 0,
      monthlyUsd: null,
    },
    {
      componentId: 'speech',
      capability: 'text_to_speech',
      componentName: 'Spoken replies',
      verdict: 'ai_needed',
      kind: 'gap',
      model: null,
      why: 'No priced model in the registry meets this need yet.',
      callsPerMonth: 0,
      tokensInPerCall: 0,
      tokensOutPerCall: 0,
      monthlyUsd: null,
    },
  ],
  monthlyUsd: '17.400000000',
  rangeUsd: { low: '8.700000000', high: '34.800000000' },
  notes: [],
  graph: {
    nodes: [
      { key: 'app', kind: 'app', label: 'Your app', monthlyUsd: null },
      {
        key: 'component:summarization',
        kind: 'component',
        label: 'Summaries',
        monthlyUsd: '17.400000000',
      },
      { key: 'component:payments', kind: 'component', label: 'Payments', monthlyUsd: null },
      {
        key: 'model:deepseek/deepseek-chat',
        kind: 'model',
        label: 'DeepSeek Chat',
        monthlyUsd: null,
      },
      { key: 'provider:deepseek', kind: 'provider', label: 'deepseek', monthlyUsd: null },
    ],
    edges: [
      { from: 'app', to: 'component:summarization', kind: 'depends_on' },
      { from: 'app', to: 'component:payments', kind: 'depends_on' },
      { from: 'component:summarization', to: 'model:deepseek/deepseek-chat', kind: 'calls' },
      { from: 'model:deepseek/deepseek-chat', to: 'provider:deepseek', kind: 'costs_through' },
    ],
  },
};

const view = (overrides: Partial<BlueprintView> = {}): BlueprintView => ({
  generation: 1,
  briefVersion: 2,
  briefChanged: false,
  createdAt: '2026-12-03T10:00:00.000Z',
  assumptions: [{ id: 'monthlyUsers', label: 'People a month', value: '1,000', origin: 'assumed' }],
  options: [
    option,
    {
      ...option,
      id: '6f1c2d1e-0000-4000-8000-0000000000b2',
      profiles: ['capable'],
      title: 'Most room',
    },
  ],
  ...overrides,
});

afterEach(() => vi.unstubAllGlobals());

describe('DecisionTable', () => {
  it('links each model to its evidence page and labels costs as estimates', () => {
    render(<DecisionTable option={option} />);
    const link = screen.getByRole('link', { name: /DeepSeek Chat/ });
    expect(link.getAttribute('href')).toBe('/models/deepseek/deepseek-chat');
    expect(screen.getByText(/USD 0.27 in and USD 1.10 out/)).toBeTruthy();
    expect(screen.getAllByText(t.estimate).length).toBeGreaterThan(0);
    expect(screen.getByText(t.noAiSpend)).toBeTruthy();
    expect(screen.getByText(t.gap)).toBeTruthy();
    expect(screen.getByText(t.notEstimated)).toBeTruthy();
  });
});

describe('Diagram', () => {
  it('has a text alternative listing every connection', () => {
    render(<Diagram option={option} />);
    expect(screen.getByRole('img', { name: t.diagramLabel })).toBeTruthy();
    const list = screen.getByRole('list', { name: t.connections });
    expect(within(list).getAllByRole('listitem')).toHaveLength(option.graph.edges.length);
    expect(within(list).getByText('Summaries uses DeepSeek Chat')).toBeTruthy();
  });
});

describe('BlueprintSection', () => {
  it('offers to design options for a confirmed project and shows them', async () => {
    const api = stubFetch({
      [`GET /api/v1/projects/${PROJECT}/blueprint`]: { status: 404 },
      [`POST /api/v1/projects/${PROJECT}/blueprint`]: { status: 201, body: view() },
    });
    render(<BlueprintSection projectId={PROJECT} confirmed />);
    await userEvent.click(await screen.findByRole('button', { name: t.design }));
    expect(api.calls.some((c) => c.method === 'POST')).toBe(true);
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Lowest cost', 'Most room']);
    expect(screen.getByText(/USD 8.70 – USD 34.80/)).toBeTruthy();
    await userEvent.click(tabs[1] as HTMLElement);
    expect(tabs[1]?.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('People a month')).toBeTruthy();
  });

  it('says whether each option fits a budget in another currency, with the rate and its date', async () => {
    stubFetch({
      [`GET /api/v1/projects/${PROJECT}/blueprint`]: {
        status: 200,
        body: view({
          budget: {
            amount: 1500,
            currency: 'INR',
            usd: '16.23',
            rate: '1 USD = 92.43 INR',
            rateDate: '2026-12-11',
            source: 'European Central Bank euro reference rates',
          },
          options: [
            { ...option, budgetFit: 'within' },
            {
              ...option,
              id: '6f1c2d1e-0000-4000-8000-0000000000b2',
              title: 'Most room',
              budgetFit: 'over',
            },
          ],
        }),
      },
    });
    render(<BlueprintSection projectId={PROJECT} confirmed />);
    expect(await screen.findByText(t.budgetFit.within)).toBeTruthy();
    expect(
      screen.getByText(
        'Your budget: INR 1,500, about USD 16.23 (1 USD = 92.43 INR, European Central Bank euro reference rates, 11 Dec 2026).',
      ),
    ).toBeTruthy();
    await userEvent.click(screen.getAllByRole('tab')[1] as HTMLElement);
    expect(screen.getByText(t.budgetFit.over)).toBeTruthy();
  });

  it('says nothing about a budget when none is known', async () => {
    stubFetch({ [`GET /api/v1/projects/${PROJECT}/blueprint`]: { status: 200, body: view() } });
    render(<BlueprintSection projectId={PROJECT} confirmed />);
    await screen.findAllByRole('tab');
    expect(screen.queryByText(/Your budget/)).toBeNull();
  });

  it('says when the brief changed since the options were designed', async () => {
    stubFetch({
      [`GET /api/v1/projects/${PROJECT}/blueprint`]: {
        status: 200,
        body: view({ briefChanged: true }),
      },
    });
    render(<BlueprintSection projectId={PROJECT} confirmed />);
    expect(await screen.findByText(t.briefChanged)).toBeTruthy();
    expect(screen.getByRole('button', { name: t.regenerate })).toBeTruthy();
  });

  it('asks to confirm the requirements first on a draft', () => {
    stubFetch({});
    render(<BlueprintSection projectId={PROJECT} confirmed={false} />);
    expect(screen.getByText(t.confirmFirst)).toBeTruthy();
    expect(screen.queryByRole('button', { name: t.design })).toBeNull();
  });
});
