import type { ProjectBrief } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import { markEdits } from './edits';

const before: ProjectBrief = {
  summary: 'Support assistant',
  capabilities: [{ id: 'summarization', origin: 'stated', quote: 'summaries' }],
  monthlyUsers: { value: 20000, origin: 'stated', quote: '20,000 users' },
  budget: { value: { amount: 30000, currency: 'INR' }, origin: 'stated', quote: '₹30,000' },
  latency: { value: 'interactive', origin: 'assumed' },
  integrations: [{ value: 'Zendesk', origin: 'stated', quote: 'Zendesk' }],
  constraints: [],
  skippedQuestions: ['budget'],
};

describe('markEdits', () => {
  it('keeps unchanged facts with their origin and marks changed ones as edited', () => {
    const next = markEdits(before, {
      ...before,
      monthlyUsers: { value: 50000, origin: 'stated', quote: 'made up' },
      budget: { value: { amount: 30000, currency: 'INR' }, origin: 'edited' },
    });
    expect(next.monthlyUsers).toEqual({ value: 50000, origin: 'edited' });
    expect(next.budget).toEqual(before.budget);
    expect(next.latency).toEqual(before.latency);
  });

  it('a client cannot claim that a new fact was stated', () => {
    const next = markEdits(before, {
      ...before,
      sensitiveData: { value: true, origin: 'stated', quote: 'x' },
      capabilities: [...before.capabilities, { id: 'translation', origin: 'stated', quote: 'x' }],
      integrations: [...before.integrations, { value: 'Slack', origin: 'stated', quote: 'x' }],
    });
    expect(next.sensitiveData).toEqual({ value: true, origin: 'edited' });
    expect(next.capabilities).toEqual([
      { id: 'summarization', origin: 'stated', quote: 'summaries' },
      { id: 'translation', origin: 'edited' },
    ]);
    expect(next.integrations[1]).toEqual({ value: 'Slack', origin: 'edited' });
  });

  it('removing a fact removes it; skipped questions are kept from the previous version', () => {
    const { latency: _latency, ...rest } = before;
    const next = markEdits(before, { ...rest, skippedQuestions: [] });
    expect(next.latency).toBeUndefined();
    expect(next.skippedQuestions).toEqual(['budget']);
  });
});
