import type { BlueprintView, ProjectView } from '@omniop/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { PlanSummary } from './plan-summary';
import { ProjectPage } from './project-view';

const ID = '6f1c2d1e-0000-4000-8000-0000000000f1';
const model = (displayName: string, stale = false) => ({
  offeringId: '6f1c2d1e-0000-4000-8000-0000000000a1',
  providerId: 'google',
  modelKey: displayName.toLowerCase(),
  displayName,
  inputPerM: '0.1',
  outputPerM: '0.4',
  stale,
});
const choice = (name: string, chosen: ReturnType<typeof model> | null) => ({
  componentId: name,
  capability: 'summarization' as const,
  componentName: name,
  verdict: 'ai_needed' as const,
  kind: chosen ? ('model' as const) : ('gap' as const),
  model: chosen,
  why: 'Because.',
  callsPerMonth: 40000,
  tokensInPerCall: 1,
  tokensOutPerCall: 1,
  monthlyUsd: chosen ? '8.000000000' : null,
});
const option = (n: number, title: string, usd: string, choices: ReturnType<typeof choice>[]) => ({
  id: `6f1c2d1e-0000-4000-8000-0000000000b${n}`,
  profiles: ['cheapest' as const],
  title,
  criterion: 'Lowest cost.',
  choices,
  monthlyUsd: usd,
  rangeUsd: { low: '4.000000000', high: '16.000000000' },
  notes: [],
  graph: { nodes: [], edges: [] },
});
const blueprint: BlueprintView = {
  generation: 1,
  briefVersion: 1,
  briefChanged: false,
  createdAt: '2026-12-03T10:00:00.000Z',
  assumptions: [
    { id: 'monthlyUsers', label: 'People per month', value: '2000', origin: 'assumed' },
  ],
  options: [
    option(1, 'Cheapest working', '8.000000000', [choice('Summaries', model('Flash Lite'))]),
    option(2, 'Most capable', '90.000000000', [
      choice('Summaries', model('Pro', true)),
      choice('Spoken replies', null),
    ]),
  ],
};
const project = (status: 'draft' | 'confirmed'): ProjectView => ({
  project: {
    id: ID,
    title: 'Support assistant',
    description: 'A support assistant.',
    status,
    version: 1,
    source: 'extracted',
    conversationId: null,
    createdAt: '2026-12-03T10:00:00.000Z',
    updatedAt: '2026-12-03T10:00:00.000Z',
  },
  brief: {
    summary: 'A support assistant.',
    capabilities: [],
    integrations: [],
    constraints: [],
    skippedQuestions: [],
  },
  questions: [],
  components: [],
});

afterEach(() => vi.unstubAllGlobals());

describe('PlanSummary', () => {
  it('leads with the cost, who it is for and what it leaves out', async () => {
    render(<PlanSummary view={blueprint} components={[]} openQuestions={2} />);
    expect(screen.getByText('USD 8.00')).toBeInTheDocument();
    expect(screen.getByText('a month for 2,000 people (assumed)')).toBeInTheDocument();
    expect(screen.getByText('USD 0.004 a month')).toBeInTheDocument();
    expect(screen.getByText(/AI models only\./)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Answer 2 open questions to sharpen this plan' }),
    ).toHaveAttribute('href', '#project-questions');

    // The dearer option has a part without a price: the figure must say so.
    await userEvent.click(screen.getByRole('radio', { name: /Most capable/ }));
    expect(screen.getByText('USD 90.00')).toBeInTheDocument();
    expect(screen.getByText(/^Not in the cost: Spoken replies\./)).toBeInTheDocument();
    expect(screen.getByText(/have not been re-confirmed/)).toBeInTheDocument();
  });
});

describe('ProjectPage', () => {
  const headings = () =>
    screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);

  it('puts the requirements and the confirm button first in a draft', async () => {
    stubFetch({ [`GET /api/v1/projects/${ID}`]: { status: 200, body: project('draft') } });
    render(<ProjectPage id={ID} />);
    expect(await screen.findByRole('button', { name: en.projects.confirm })).toBeInTheDocument();
    expect(headings()[0]).toBe(en.projects.understood);
  });

  it('puts the answer first once there is a plan, and one choice moves every section', async () => {
    stubFetch({
      [`GET /api/v1/projects/${ID}`]: { status: 200, body: project('confirmed') },
      [`GET /api/v1/projects/${ID}/blueprint`]: { status: 200, body: blueprint },
    });
    render(<ProjectPage id={ID} />);
    const summary = await screen.findByRole('region', { name: en.planSummary.title });
    expect(headings()[0]).toBe(en.planSummary.title);
    await userEvent.click(within(summary).getByRole('radio', { name: /Most capable/ }));
    expect(screen.getByRole('tab', { name: 'Most capable' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByLabelText(en.handoff.choose)).toHaveDisplayValue('Most capable');
    expect(await screen.findByLabelText(en.watch.choose)).toHaveDisplayValue('Most capable');
    const menu = screen.getByRole('navigation', { name: en.planNav.label });
    expect(within(menu).getAllByRole('link')[0]).toHaveTextContent('At a glance');
  });

  it('takes the person to the answer after the first design', async () => {
    stubFetch({
      [`GET /api/v1/projects/${ID}`]: { status: 200, body: project('confirmed') },
      [`GET /api/v1/projects/${ID}/blueprint`]: { status: 404, body: { error: 'not_found' } },
      [`POST /api/v1/projects/${ID}/blueprint`]: { status: 200, body: blueprint },
    });
    render(<ProjectPage id={ID} />);
    await userEvent.click(await screen.findByRole('button', { name: en.blueprint.design }));
    await vi.waitFor(() =>
      expect(screen.getByRole('heading', { name: en.planSummary.title })).toHaveFocus(),
    );
  });
});
