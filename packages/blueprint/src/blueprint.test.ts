import type { ProjectBrief } from '@omniop/contracts';
import { decompose } from '@omniop/intelligence';
import type { Candidate, Needs } from '@omniop/registry';
import { describe, expect, it } from 'vitest';
import { buildBlueprint, checkGrounding } from './index';

const now = new Date('2026-12-03T00:00:00.000Z');
let n = 0;
const model = (
  key: string,
  input: string,
  output: string,
  extra: Partial<Candidate> = {},
): Candidate => ({
  offeringId: `6f1c2d1e-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  providerId: 'acme',
  modelKey: key,
  displayName: key,
  inputPerM: input,
  outputPerM: output,
  contextWindow: 32000,
  reasoning: false,
  openWeights: false,
  toolCall: true,
  inputModalities: ['text'],
  outputModalities: ['text'],
  releaseDate: '2026-06-01',
  stale: false,
  ...extra,
});
const tiny = model('tiny', '0.10', '0.40', { cachedInputPerM: '0.025' });
const smart = model('smart', '1', '4', { reasoning: true, contextWindow: 200000 });
const huge = model('huge', '5', '25', { reasoning: true, contextWindow: 1000000 });
const open = model('open', '0.20', '0.60', { openWeights: true });
const vision = model('vision', '0.30', '1.20', { contextWindow: 128000 });
const TEXT = [tiny, smart, huge, open, vision];

/** Candidates by need: text models for language work, only `vision` sees images, nothing hears audio. */
const candidates = (needs: Needs): Candidate[] => {
  if (needs.inputModalities?.includes('audio') || needs.outputModalities?.includes('audio'))
    return [];
  if (needs.inputModalities?.includes('image')) return [vision];
  if (needs.openWeights) return TEXT.filter((c) => c.openWeights);
  return TEXT;
};
const brief = (ids: string[], extra: Partial<ProjectBrief> = {}): ProjectBrief => ({
  summary: 'x',
  capabilities: ids.map((id) => ({ id: id as never, origin: 'stated' as const })),
  monthlyUsers: { value: 1000, origin: 'stated', quote: '1,000 users' },
  requestsPerUserPerMonth: { value: 10, origin: 'answered' },
  integrations: [],
  constraints: [],
  skippedQuestions: [],
  ...extra,
});
const build = (b: ProjectBrief) =>
  buildBlueprint({ brief: b, components: decompose(b), candidates, now });
const option = (bp: ReturnType<typeof build>, profile: string) =>
  bp.options.find((o) => o.profiles.includes(profile as never));

describe('buildBlueprint', () => {
  it('a project with only conventional parts has one option with no AI spend', () => {
    const bp = build(brief(['payments', 'user_accounts']));
    expect(bp.options).toHaveLength(1);
    expect(bp.options[0]?.choices.every((c) => c.kind === 'conventional')).toBe(true);
    expect(bp.options[0]?.monthlyUsd).toBe('0.000000000');
  });

  it('cheapest uses one model for all language work and prices it exactly from assumptions', () => {
    const cheapest = option(build(brief(['summarization', 'classification'])), 'cheapest');
    const models = cheapest?.choices.map((c) => c.model?.modelKey);
    expect(models).toEqual(['tiny', 'tiny']);
    // 1,000 users × 10 uses = 10,000 calls each.
    // summarization 2,000 in / 300 out: 20M in × 0.10 + 3M out × 0.40 = 2.00 + 1.20 = 3.20
    // classification 300 in / 20 out: 3M in × 0.10 + 0.2M out × 0.40 = 0.30 + 0.08 = 0.38
    expect(cheapest?.monthlyUsd).toBe('3.580000000');
    expect(cheapest?.rangeUsd).toEqual({ low: '1.790000000', high: '7.160000000' });
  });

  it('balanced and capable follow their stated criteria', () => {
    const bp = build(brief(['summarization']));
    expect(option(bp, 'balanced')?.choices[0]?.model?.modelKey).toBe('smart');
    expect(option(bp, 'capable')?.choices[0]?.model?.modelKey).toBe('huge');
    expect(option(bp, 'balanced')?.criterion).toMatch(/reasoning mode/);
  });

  it('a privacy-first option appears only for sensitive data, with open weights', () => {
    expect(option(build(brief(['summarization'])), 'private')).toBeUndefined();
    const sensitive = build(
      brief(['summarization'], { sensitiveData: { value: true, origin: 'answered' } }),
    );
    expect(option(sensitive, 'private')?.choices[0]?.model?.modelKey).toBe('open');
    expect(option(sensitive, 'private')?.notes.join(' ')).toMatch(/hosting cost not included/i);
  });

  it('a need no priced model meets is stated as a gap, never filled with a guess', () => {
    const cheapest = option(build(brief(['speech_to_text'])), 'cheapest');
    expect(cheapest?.choices[0]).toMatchObject({ kind: 'gap', model: null, monthlyUsd: null });
    expect(cheapest?.choices[0]?.why).toMatch(/no priced model/i);
  });

  it('special inputs get a model that can handle them', () => {
    const cheapest = option(build(brief(['image_understanding', 'summarization'])), 'cheapest');
    expect(cheapest?.choices.map((c) => c.model?.modelKey)).toEqual(['vision', 'tiny']);
  });

  it('carries the cached input price when the registry lists one', () => {
    const bp = build(brief(['summarization']));
    const cheapest = option(bp, 'cheapest')?.choices.find((c) => c.kind === 'model');
    expect(cheapest?.model).toMatchObject({ modelKey: 'tiny', cachedInputPerM: '0.025' });
    const capable = option(bp, 'capable')?.choices.find((c) => c.kind === 'model');
    expect(capable?.model?.cachedInputPerM).toBeUndefined();
  });

  it('options that pick the same models are merged', () => {
    const only = (needs: Needs) => (needs.openWeights ? [] : [smart]);
    const bp = buildBlueprint({
      brief: brief(['summarization']),
      components: decompose(brief(['summarization'])),
      candidates: only,
      now,
    });
    expect(bp.options).toHaveLength(1);
    expect(bp.options[0]?.profiles).toEqual(['cheapest', 'balanced', 'capable']);
    // The merged option still says, in words, every rule it satisfies.
    expect(bp.options[0]?.criterion).toMatch(
      /^The same models win under every rule here: Lowest estimated.*reasoning mode.*Largest context window/s,
    );
  });

  it('lists every assumption with its origin', () => {
    const bp = buildBlueprint({
      brief: { ...brief(['summarization']), monthlyUsers: undefined },
      components: decompose(brief(['summarization'])),
      candidates,
      now,
    });
    expect(bp.assumptions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'monthlyUsers', value: '1000', origin: 'assumed' }),
        expect.objectContaining({ id: 'requestsPerUserPerMonth', value: '10', origin: 'answered' }),
        expect.objectContaining({ id: 'tokens:summarization', origin: 'assumed' }),
      ]),
    );
  });

  it('builds a graph: app → components → models → providers', () => {
    const graph = option(build(brief(['summarization', 'payments'])), 'cheapest')?.graph;
    expect(graph?.edges).toEqual(
      expect.arrayContaining([
        { from: 'app', to: 'component:summarization', kind: 'depends_on' },
        { from: 'app', to: 'component:payments', kind: 'depends_on' },
        { from: 'component:summarization', to: 'model:acme/tiny', kind: 'calls' },
        { from: 'model:acme/tiny', to: 'provider:acme', kind: 'costs_through' },
      ]),
    );
  });

  it('every explanation passes the evidence check', () => {
    for (const o of build(brief(['summarization', 'classification', 'image_understanding']))
      .options) {
      for (const c of o.choices)
        expect(
          checkGrounding(c.why, c.model ? [c.model.inputPerM, c.model.outputPerM] : []),
        ).toEqual([]);
    }
  });
});

describe('checkGrounding', () => {
  it('flags a number that is not in the evidence', () => {
    expect(checkGrounding('Costs USD 0.10 in and USD 9.99 out', ['0.10', '0.40'])).toEqual([
      '9.99',
    ]);
    expect(checkGrounding('Costs USD 0.10 in and USD 0.40 out', ['0.10', '0.40'])).toEqual([]);
  });
});
