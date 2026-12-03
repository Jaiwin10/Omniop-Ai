import type { ProjectView } from '@omniop/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { BriefView } from './brief-view';
import { ComponentsList } from './components-list';
import { Questions } from './questions';

const t = en.projects;
const ID = '6f1c2d1e-0000-4000-8000-0000000000f1';
const view = (overrides: Partial<ProjectView> = {}): ProjectView => ({
  project: {
    id: ID,
    title: 'Support assistant',
    description: 'A support assistant for 20,000 users.',
    status: 'draft',
    version: 1,
    source: 'extracted',
    conversationId: null,
    createdAt: '2026-12-03T10:00:00.000Z',
    updatedAt: '2026-12-03T10:00:00.000Z',
  },
  brief: {
    summary: 'A support assistant.',
    capabilities: [{ id: 'summarization', origin: 'stated', quote: 'summaries' }],
    monthlyUsers: { value: 20000, origin: 'stated', quote: '20,000 users' },
    latency: { value: 'interactive', origin: 'assumed' },
    sensitiveData: { value: true, origin: 'answered' },
    integrations: [],
    constraints: [],
    skippedQuestions: [],
  },
  questions: [
    {
      id: 'budget',
      prompt: 'What monthly budget do you have for running it?',
      kind: 'money',
      defaultLabel: 'If you skip, Omniop compares options without a budget limit.',
    },
    {
      id: 'languages',
      prompt: 'Which languages must it work in?',
      kind: 'languages',
      defaultLabel: 'If you skip, Omniop assumes English only.',
    },
  ],
  components: [
    {
      id: 'summarization',
      capability: 'summarization',
      name: 'Summaries',
      purpose: 'Shortening long text.',
      verdict: 'ai_needed',
      reason: 'Writing a faithful summary needs a language model.',
      nonAiOption: 'Show the first paragraphs.',
      aiOption: 'A small language model.',
      costDrivers: [],
      risks: [],
    },
    {
      id: 'payments',
      capability: 'payments',
      name: 'Payments',
      purpose: 'Charging customers.',
      verdict: 'no_ai',
      reason: 'Money calculations must be exact.',
      nonAiOption: 'A payment provider.',
      aiOption: null,
      costDrivers: [],
      risks: [],
    },
  ],
  ...overrides,
});

afterEach(() => vi.unstubAllGlobals());

describe('BriefView', () => {
  it('labels every fact with where it came from', () => {
    render(<BriefView view={view()} onSaved={vi.fn()} />);
    const users = screen.getByRole('group', { name: t.facts.monthlyUsers ?? '' });
    expect(within(users).getByText('20,000')).toBeInTheDocument();
    expect(within(users).getByText(t.origins.stated ?? '')).toBeInTheDocument();
    expect(within(users).getByText(/“20,000 users”/)).toBeInTheDocument();
    expect(
      within(screen.getByRole('group', { name: t.facts.latency ?? '' })).getByText(
        t.origins.assumed ?? '',
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('group', { name: t.facts.sensitiveData ?? '' })).getByText(
        t.origins.answered ?? '',
      ),
    ).toBeInTheDocument();
  });

  it('edits a fact and saves a new version', async () => {
    const saved = view();
    const { calls } = stubFetch({
      [`PUT /api/v1/projects/${ID}/brief`]: { status: 200, body: saved },
    });
    const onSaved = vi.fn();
    render(<BriefView view={view()} onSaved={onSaved} />);
    await userEvent.click(screen.getByRole('button', { name: t.edit }));
    const users = screen.getByLabelText(t.facts.monthlyUsers ?? '');
    await userEvent.clear(users);
    await userEvent.type(users, '50000');
    await userEvent.click(screen.getByRole('button', { name: t.save }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
    const body = calls[0]?.body as { brief: { monthlyUsers: { value: number } } };
    expect(body.brief.monthlyUsers.value).toBe(50000);
  });
});

describe('Questions', () => {
  it('shows each default, and sends answers and skips together', async () => {
    const { calls } = stubFetch({
      [`POST /api/v1/projects/${ID}/answers`]: { status: 200, body: view({ questions: [] }) },
    });
    const onSaved = vi.fn();
    render(<Questions projectId={ID} questions={view().questions} onSaved={onSaved} />);
    expect(screen.getByText('If you skip, Omniop assumes English only.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(t.money.amount), '30000');
    await userEvent.selectOptions(screen.getByLabelText(t.money.currency), 'INR');
    await userEvent.click(
      screen.getByRole('checkbox', { name: t.skipQuestion('Which languages must it work in?') }),
    );
    await userEvent.click(screen.getByRole('button', { name: t.saveAnswers }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(calls[0]?.body).toEqual({
      answers: [
        { id: 'budget', value: { amount: 30000, currency: 'INR' } },
        { id: 'languages', skip: true },
      ],
    });
  });
});

describe('ComponentsList', () => {
  it('groups components by verdict with their reasons', () => {
    render(<ComponentsList components={view().components} />);
    const needs = screen.getByRole('region', { name: t.verdicts.ai_needed ?? '' });
    expect(within(needs).getByText('Summaries')).toBeInTheDocument();
    expect(within(needs).getByText(/faithful summary/)).toBeInTheDocument();
    const plain = screen.getByRole('region', { name: t.verdicts.no_ai ?? '' });
    expect(within(plain).getByText('Payments')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: t.verdicts.ai_optional ?? '' })).toBeNull();
  });
});
