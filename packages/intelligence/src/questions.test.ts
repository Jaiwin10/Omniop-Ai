import type { ProjectBrief } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import { applyAnswers, questionsFor } from './questions';

const empty: ProjectBrief = {
  summary: 'x',
  capabilities: [],
  integrations: [],
  constraints: [],
  skippedQuestions: [],
};

describe('questions', () => {
  it('an empty brief asks five questions in order of impact', () => {
    expect(questionsFor(empty).map((q) => q.id)).toEqual([
      'monthlyUsers',
      'budget',
      'sensitiveData',
      'languages',
      'latency',
    ]);
  });

  it('stated facts are not asked again, assumed ones are', () => {
    const brief: ProjectBrief = {
      ...empty,
      monthlyUsers: { value: 20000, origin: 'stated', quote: '20,000 users' },
      budget: { value: { amount: 30000, currency: 'INR' }, origin: 'stated', quote: '₹30,000' },
      latency: { value: 'interactive', origin: 'assumed' },
    };
    expect(questionsFor(brief).map((q) => q.id)).toEqual(['sensitiveData', 'languages', 'latency']);
  });

  it('every question states the default used if skipped', () => {
    for (const q of questionsFor(empty)) expect(q.defaultLabel.length).toBeGreaterThan(0);
  });

  it('an answer is recorded as answered; a skip records the default as assumed', () => {
    const next = applyAnswers(empty, [
      { id: 'monthlyUsers', value: 5000 },
      { id: 'budget', skip: true },
      { id: 'languages', value: ['English', 'Spanish'] },
    ]);
    expect(next.monthlyUsers).toEqual({ value: 5000, origin: 'answered' });
    // "No budget limit" has no value to record: the skip itself is remembered instead.
    expect(next.budget).toBeUndefined();
    expect(next.skippedQuestions).toEqual(['budget']);
    expect(next.languages).toEqual({ value: ['English', 'Spanish'], origin: 'answered' });
    const skippedUsers = applyAnswers(empty, [{ id: 'monthlyUsers', skip: true }]);
    expect(skippedUsers.monthlyUsers).toEqual({ value: 1000, origin: 'assumed' });
  });

  it('a skipped question is not asked again', () => {
    const next = applyAnswers(empty, [
      { id: 'budget', skip: true },
      { id: 'latency', skip: true },
    ]);
    expect(questionsFor(next).map((q) => q.id)).toEqual([
      'monthlyUsers',
      'sensitiveData',
      'languages',
    ]);
  });

  it('a skip never overwrites a stated fact', () => {
    const stated: ProjectBrief = {
      ...empty,
      sensitiveData: { value: true, origin: 'stated', quote: 'medical records' },
    };
    expect(applyAnswers(stated, [{ id: 'sensitiveData', skip: true }]).sensitiveData).toEqual(
      stated.sensitiveData,
    );
  });

  it('an answer of the wrong type is refused', () => {
    expect(() => applyAnswers(empty, [{ id: 'monthlyUsers', value: 'lots' }])).toThrow();
  });
});
