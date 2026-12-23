import { startingTwin } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import { fixtureSnapshot } from './fixture';
import { buildHandoff, HANDOFF_FILES } from './index';

const files = (s = fixtureSnapshot()) => new Map(buildHandoff(s).map((f) => [f.path, f.content]));
const all = (s = fixtureSnapshot()) =>
  buildHandoff(s)
    .map((f) => f.content)
    .join('\n');

const stress = {
  inputs: { ...startingTwin({ usesTools: true }), guards: { maxSteps: 5, monthlyCapUsd: 40 } },
  months: 10_000,
  normalUsd: '12.000000000',
  badUsd: '31.500000000',
  veryBadUsd: '40.000000000',
};

describe('buildHandoff', () => {
  it('tells developers which limits to build, once a stress test was saved', () => {
    const tested = files(fixtureSnapshot({ stress }));
    const limits = tested.get('COST_LIMITS.md') ?? '';
    expect(limits).toContain('At most 5 model calls to finish one use');
    expect(limits).toContain('Stop at USD 40.00 a month');
    expect(limits).toContain('USD 31.50');
    expect(limits).toContain('not measurements');
    expect(limits).not.toContain('Ask again');
    expect(tested.get('CLAUDE.md')).toContain('Build in every limit in COST_LIMITS.md');

    const none = { ...stress, inputs: { ...stress.inputs, guards: {} } };
    const open = files(fixtureSnapshot({ stress: none }));
    expect(open.get('COST_LIMITS.md')).toContain('**To decide:** no limits were chosen');
    expect(open.get('CLAUDE.md')).not.toContain('COST_LIMITS.md');

    // Packages approved before there was a stress test stay exactly as they were.
    expect(files().has('COST_LIMITS.md')).toBe(false);
    expect(all()).not.toContain('COST_LIMITS.md');
    expect(all()).not.toContain('omniop-check');
    expect(open.get('AGENTS.md')).toContain('node omniop-check.mjs --plan');
  });

  it('produces the full package in a fixed order', () => {
    expect(buildHandoff(fixtureSnapshot({ stress })).map((f) => f.path)).toEqual([
      ...HANDOFF_FILES,
    ]);
    expect(HANDOFF_FILES).toEqual([
      'README.md',
      'DECISION_RECEIPT.md',
      'PROJECT_REQUIREMENTS.md',
      'ARCHITECTURE.md',
      'SYSTEM_DIAGRAM.md',
      'TECH_STACK.md',
      'IMPLEMENTATION_PLAN.md',
      'API_INVENTORY.md',
      'DATABASE_DESIGN.md',
      'COST_ASSUMPTIONS.md',
      'COST_LIMITS.md',
      'TESTING_STRATEGY.md',
      'CLAUDE.md',
      'AGENTS.md',
      '.cursor/rules/omniop.mdc',
      'omniop-decision.json',
    ]);
  });

  it('puts versions in every document and sources with dates beside prices', () => {
    for (const [path, content] of files()) {
      if (path.endsWith('.md'))
        expect(content, path).toContain('requirements v3 · design 2 · handoff v1');
    }
    const costs = files().get('COST_ASSUMPTIONS.md') ?? '';
    expect(costs).toContain('LiteLLM model prices');
    expect(costs).toContain('2026-12-09');
  });

  it('names only the integrations the person named, and marks unknowns as to decide', () => {
    const api = files().get('API_INVENTORY.md') ?? '';
    expect(api).toContain('Zendesk');
    expect(api).toMatch(/Zendesk[^\n]*to decide/i);
    expect(api).toContain('@anthropic-ai/sdk');
    const db = files().get('DATABASE_DESIGN.md') ?? '';
    expect(db).toMatch(/Tables and fields: to decide/);
    expect(db).toContain('sensitive');
  });

  it('a gap stays a gap, and conventional parts carry no model', () => {
    const snapshot = fixtureSnapshot();
    const option = snapshot.design.option;
    const base = option.choices[2];
    if (!base) throw new Error('the fixture needs three choices');
    const gap = {
      ...base,
      componentId: 'speech',
      componentName: 'Spoken replies',
      capability: 'text_to_speech' as const,
      verdict: 'ai_needed' as const,
      kind: 'gap' as const,
      why: 'No priced model in the registry meets this need yet.',
    };
    const text =
      files({
        ...snapshot,
        design: { ...snapshot.design, option: { ...option, choices: [...option.choices, gap] } },
      }).get('TECH_STACK.md') ?? '';
    expect(text).toMatch(/Spoken replies[^\n]*No priced option yet/);
    expect(text).toMatch(/Payments[^\n]*A payment provider/);
  });

  it('includes measured results only when ProofLab has run', () => {
    expect(files().get('TESTING_STRATEGY.md')).toContain('Not tested on your own examples yet');
    const tested = fixtureSnapshot({
      proof: {
        finishedAt: '2026-12-08T10:00:00.000Z',
        cases: [
          {
            id: 'refund',
            input: 'Can I get a refund?',
            expected: { kind: 'contains', all: ['refund'], none: [] },
          },
        ],
        summary: [
          {
            providerId: 'anthropic',
            modelKey: 'claude-haiku-4-5',
            displayName: 'Claude Haiku 4.5',
            cases: 1,
            passed: 1,
            failed: 0,
            needsReview: 0,
            errors: 0,
            retries: 0,
            medianLatencyMs: 800,
            inputTokens: 30,
            outputTokens: 20,
            costUsd: '0.000130000',
            costPerSuccessUsd: '0.000130000',
          },
        ],
      },
    });
    const testing = files(tested).get('TESTING_STRATEGY.md') ?? '';
    expect(testing).toContain('Can I get a refund?');
    expect(testing).toContain('1 of 1');
    expect(files(tested).get('DECISION_RECEIPT.md')).toContain('measured');
  });

  it('tells coding agents where to read and never to commit secrets', () => {
    for (const path of ['CLAUDE.md', 'AGENTS.md', '.cursor/rules/omniop.mdc']) {
      const text = files().get(path) ?? '';
      expect(text, path).toContain('PROJECT_REQUIREMENTS.md');
      expect(text, path).toMatch(/environment variables/);
      expect(text, path).toMatch(/never commit/i);
      expect(text, path).toMatch(/To decide/);
    }
    expect(files().get('.cursor/rules/omniop.mdc')).toMatch(
      /^---\ndescription: .+\nalwaysApply: true\n---/,
    );
    expect(all()).not.toMatch(/sk-[A-Za-z0-9]/);
  });

  it('the JSON is the frozen snapshot, and the output is deterministic', () => {
    expect(JSON.parse(files().get('omniop-decision.json') ?? '{}')).toEqual(fixtureSnapshot());
    expect(buildHandoff(fixtureSnapshot())).toEqual(buildHandoff(fixtureSnapshot()));
    expect(all()).toMatchSnapshot();
  });

  it('states business figures in their own currency, with the rate and its date', () => {
    const inputs = {
      currency: 'INR' as const,
      pricePerCustomer: '499',
      payingPercent: 10,
      paymentFeePercent: 2,
      paymentFeeFixed: '0',
      hostingMonthly: '2500',
      otherMonthly: '0',
    };
    const costs = (
      rates: { date: string; source: string; perUsd: Record<string, string> } | null,
    ) =>
      files({
        ...fixtureSnapshot(),
        economics: { inputs, usesPerPerson: 20, saved: true, rates },
      }).get('COST_ASSUMPTIONS.md') ?? '';
    const withRate = costs({
      date: '2026-12-11',
      source: 'ECB',
      perUsd: { USD: '1', INR: '92.5' },
    });
    expect(withRate).toContain('Price INR 499 per paying customer');
    // 100 people, 10 paying INR 499.
    expect(withRate).toContain('INR 4,990.00');
    expect(withRate).toContain('Converted at 1 USD = 92.5 INR (ECB, 2026-12-11).');
    expect(costs(null)).toContain('To decide: no official exchange rate was available');
  });
});
