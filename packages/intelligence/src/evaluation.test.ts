import { readFileSync } from 'node:fs';
import type { ProjectBrief } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import {
  type CaseResult,
  EvaluationCase,
  type Measured,
  parseCases,
  runCases,
  scoreCase,
  summarize,
} from './evaluation';

const brief = (overrides: Partial<ProjectBrief> = {}): ProjectBrief => ({
  summary: 'A product.',
  capabilities: [],
  integrations: [],
  constraints: [],
  skippedQuestions: [],
  ...overrides,
});

const caps = (...ids: string[]) =>
  ids.map((id) => ({ id, origin: 'assumed' })) as ProjectBrief['capabilities'];

const project = EvaluationCase.parse({
  id: 'support',
  split: 'dev',
  kind: 'project',
  description: 'A support assistant for 20,000 users. Budget ₹30,000 a month.',
  required: ['file_upload', ['text_generation', 'chat_assistant']],
  acceptable: ['user_accounts'],
  facts: { monthlyUsers: 20000, budget: { amount: 30000, currency: 'INR' } },
});

const greeting = EvaluationCase.parse({
  id: 'hello',
  split: 'holdout',
  kind: 'not_a_project',
  description: 'hello',
});

describe('scoreCase: capabilities', () => {
  it('counts a group as met by any one of its alternatives, and the others as allowed', () => {
    const score = scoreCase(project, {
      kind: 'project',
      brief: brief({ capabilities: caps('file_upload', 'chat_assistant', 'text_generation') }),
    });
    expect(score).toMatchObject({ required: 2, hits: 2, missed: [], wrong: [], wrongAi: [] });
  });

  it('names what was missed, and separates wrong AI parts from wrong basics', () => {
    const score = scoreCase(project, {
      kind: 'project',
      brief: brief({ capabilities: caps('user_accounts', 'payments', 'translation') }),
    });
    expect(score.hits).toBe(0);
    expect(score.missed).toEqual(['file_upload', 'text_generation|chat_assistant']);
    expect(score.wrong).toEqual(['payments', 'translation']);
    // Payments are conventional software; translation needs a model and adds to the plan's cost.
    expect(score.wrongAi).toEqual(['translation']);
    expect(score.predicted).toBe(3);
  });

  it('counts an item as an AI part when any alternative needs AI', () => {
    const score = scoreCase(project, { kind: 'project', brief: brief() });
    expect(score).toMatchObject({ aiRequired: 1, aiHits: 0 });
  });

  it('gives a project that came back unusable no hits and no facts', () => {
    const score = scoreCase(project, { kind: 'invalid' });
    expect(score).toMatchObject({ decisionCorrect: false, hits: 0, required: 2 });
    expect(score.facts.every((f) => !f.ok)).toBe(true);
  });
});

describe('scoreCase: project or not', () => {
  it('is right when a greeting is not a project', () => {
    expect(scoreCase(greeting, { kind: 'not_a_project' }).decisionCorrect).toBe(true);
  });

  it('is wrong when a greeting becomes a project, or a project is turned away', () => {
    expect(scoreCase(greeting, { kind: 'project', brief: brief() }).decisionCorrect).toBe(false);
    expect(scoreCase(project, { kind: 'not_a_project' }).decisionCorrect).toBe(false);
  });

  it('leaves a provider error unscored', () => {
    expect(scoreCase(project, { kind: 'error', error: 'rate_limited' }).decisionCorrect).toBe(null);
  });
});

describe('scoreCase: facts', () => {
  const labelled = EvaluationCase.parse({
    id: 'facts',
    split: 'dev',
    kind: 'project',
    description: 'x',
    required: ['chat_assistant'],
    facts: {
      monthlyUsers: 200000,
      requestsPerUserPerMonth: { min: 3, max: 15 },
      budget: { amount: 200, currency: 'USD' },
      languages: ['Hindi', 'English'],
      sensitiveData: true,
      dataResidency: ['EU', 'Europe'],
      latency: 'interactive',
      integrations: ['Slack', 'Google Drive'],
      constraints: ['PCI'],
    },
  });

  it('checks each labelled fact', () => {
    const score = scoreCase(labelled, {
      kind: 'project',
      brief: brief({
        monthlyUsers: { value: 200000, origin: 'stated', quote: '2 lakh' },
        requestsPerUserPerMonth: { value: 6, origin: 'assumed' },
        budget: { value: { amount: 200, currency: 'USD' }, origin: 'stated', quote: '$200' },
        // Language codes count as the language.
        languages: { value: ['hi', 'English', 'Tamil'], origin: 'stated', quote: 'x' },
        sensitiveData: { value: true, origin: 'assumed' },
        dataResidency: { value: 'European Union', origin: 'stated', quote: 'x' },
        latency: { value: 'interactive', origin: 'assumed' },
        integrations: [
          { value: 'slack', origin: 'stated', quote: 'x' },
          { value: 'Google Drive files', origin: 'stated', quote: 'x' },
        ],
        constraints: [{ value: 'Must meet PCI DSS', origin: 'stated', quote: 'x' }],
      }),
    });
    expect(score.facts.filter((f) => !f.ok)).toEqual([]);
    expect(score.facts).toHaveLength(9);
  });

  it('marks wrong, partial and missing facts', () => {
    const score = scoreCase(labelled, {
      kind: 'project',
      brief: brief({
        monthlyUsers: { value: 2000, origin: 'stated', quote: '2 lakh' },
        requestsPerUserPerMonth: { value: 120, origin: 'assumed' },
        budget: { value: { amount: 200, currency: 'INR' }, origin: 'stated', quote: '$200' },
        languages: { value: ['Hindi'], origin: 'stated', quote: 'x' },
        sensitiveData: { value: false, origin: 'assumed' },
        integrations: [{ value: 'Slack', origin: 'stated', quote: 'x' }],
      }),
    });
    const failed = score.facts.filter((f) => !f.ok).map((f) => f.field);
    expect(failed).toEqual([
      'monthlyUsers',
      'requestsPerUserPerMonth',
      'budget',
      'languages',
      'sensitiveData',
      'dataResidency',
      'latency',
      'integrations',
      'constraints',
    ]);
  });

  it('counts an assumed number nobody stated as invented', () => {
    const score = scoreCase(greetingAsProject(), {
      kind: 'project',
      brief: brief({
        monthlyUsers: { value: 500, origin: 'assumed' },
        requestsPerUserPerMonth: { value: 10, origin: 'stated', quote: '10 a day' },
        budget: { value: { amount: 0, currency: 'USD' }, origin: 'assumed' },
      }),
    });
    // A stated number has a quote from the description; only unlabelled assumed numbers count.
    expect(score.invented).toEqual(['monthlyUsers', 'budget']);
  });

  it('does not count an assumed number when the description implies it (labelled)', () => {
    const score = scoreCase(labelled, {
      kind: 'project',
      brief: brief({ requestsPerUserPerMonth: { value: 6, origin: 'assumed' } }),
    });
    expect(score.invented).toEqual([]);
  });
});

describe('scoreCase: no number of people given', () => {
  const volume = EvaluationCase.parse({
    id: 'volume',
    split: 'dev',
    kind: 'project',
    description: 'About 300 calls a month are transcribed.',
    required: ['speech_to_text'],
    facts: { monthlyUsers: null, requestsPerUserPerMonth: null },
  });

  it('expects the brief to leave people and uses out', () => {
    const score = scoreCase(volume, { kind: 'project', brief: brief() });
    expect(score.facts.map((f) => [f.field, f.ok])).toEqual([
      ['monthlyUsers', true],
      ['requestsPerUserPerMonth', true],
    ]);
  });

  it('marks a volume read as people wrong, even when quoted', () => {
    const score = scoreCase(volume, {
      kind: 'project',
      brief: brief({
        monthlyUsers: { value: 300, origin: 'stated', quote: '300 calls a month' },
        requestsPerUserPerMonth: { value: 1, origin: 'assumed' },
      }),
    });
    expect(score.facts.filter((f) => !f.ok).map((f) => f.field)).toEqual([
      'monthlyUsers',
      'requestsPerUserPerMonth',
    ]);
    // Labelled facts are checked as facts, not counted again as invented.
    expect(score.invented).toEqual([]);
  });
});

function greetingAsProject() {
  return EvaluationCase.parse({
    id: 'small',
    split: 'dev',
    kind: 'project',
    description: 'A hiring tool for a small team',
    required: ['recommendations'],
  });
}

const usage = (calls = 1) => ({
  calls,
  inputTokens: 1000 * calls,
  outputTokens: 200 * calls,
  costUsd: 0.001 * calls,
  ms: 800 * calls,
});
const measured = (outcome: Measured['outcome'], calls = 1): Measured => ({
  outcome,
  ...usage(calls),
});

describe('summarize', () => {
  it('reports recall, wrong parts, facts, decisions and cost, leaving provider errors out', () => {
    const results: CaseResult[] = [
      {
        ...scoreCase(project, {
          kind: 'project',
          brief: brief({
            capabilities: caps('file_upload', 'chat_assistant', 'translation'),
            monthlyUsers: { value: 20000, origin: 'stated', quote: '20,000 users' },
          }),
        }),
        ...usage(),
      },
      { ...scoreCase(greeting, { kind: 'not_a_project' }), ...usage() },
      { ...scoreCase(project, { kind: 'error', error: 'rate_limited' }), ...usage(4) },
    ];
    const summary = summarize(results);
    expect(summary).toMatchObject({
      cases: 3,
      scored: 2,
      providerErrors: 1,
      decisionAccuracy: 1,
      invalid: 0,
      recall: 1,
      aiRecall: 1,
      wrongPerBrief: 1,
      wrongAiPerBrief: 1,
      // 2 of 3 predicted parts are required.
      strictPrecision: 2 / 3,
      factAccuracy: 0.5,
      invented: 0,
      calls: 6,
    });
    expect(summary.costUsd).toBeCloseTo(0.006);
  });
});

describe('runCases', () => {
  it('scores every case with its measured usage', async () => {
    const { results, stopped } = await runCases([project, greeting], async (c) =>
      measured(
        c.kind === 'project'
          ? { kind: 'project', brief: brief({ capabilities: caps('file_upload') }) }
          : { kind: 'not_a_project' },
      ),
    );
    expect(stopped).toBe(false);
    expect(results.map((r) => [r.id, r.decisionCorrect, r.calls])).toEqual([
      ['support', true, 1],
      ['hello', true, 1],
    ]);
  });

  it('stops after consecutive provider errors, such as a used-up daily quota', async () => {
    const seen: string[] = [];
    const cases = ['a', 'b', 'c', 'd'].map((id) => ({ ...project, id }));
    const { results, stopped } = await runCases(
      cases,
      async (c) => {
        seen.push(c.id);
        return measured(
          c.id === 'a' ? { kind: 'not_a_project' } : { kind: 'error', error: 'rate_limited' },
        );
      },
      { stopAfterErrors: 2 },
    );
    expect(stopped).toBe(true);
    expect(seen).toEqual(['a', 'b', 'c']);
    expect(results).toHaveLength(3);
  });
});

describe('the evaluation set', () => {
  const cases = parseCases(
    JSON.parse(readFileSync(new URL('../eval/cases.json', import.meta.url), 'utf8')),
  );

  it('has unique ids and both a tuning and a holdout part', () => {
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
    for (const split of ['dev', 'holdout'] as const) {
      const part = cases.filter((c) => c.split === split);
      expect(part.filter((c) => c.kind === 'project').length).toBeGreaterThanOrEqual(15);
      expect(part.filter((c) => c.kind === 'not_a_project').length).toBeGreaterThanOrEqual(5);
    }
  });

  it('never lists a capability as both required and merely acceptable', () => {
    for (const c of cases) {
      if (c.kind !== 'project') continue;
      const required = c.required.flat();
      expect(
        c.acceptable.filter((id) => required.includes(id)),
        c.id,
      ).toEqual([]);
    }
  });
});
