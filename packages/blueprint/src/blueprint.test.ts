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
const vision = model('vision', '0.30', '1.20', {
  contextWindow: 128000,
  inputModalities: ['text', 'image'],
});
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
  describe('only models built for the job (KI-97)', () => {
    // Seen live: an image model and a 22M-parameter safety filter won "cheapest" for text work.
    const imageMaker = model('accounts/fireworks/models/SSD-1B', '0.00013', '0.00013', {
      displayName: 'accounts/fireworks/models/SSD-1B',
      outputModalities: ['image'],
      openWeights: true,
    });
    const guard = model('llama-prompt-guard-2-22m', '0.03', '0.03', {
      displayName: 'Llama Prompt Guard 2 22M',
      contextWindow: 512,
      openWeights: true,
    });
    const shortContext = model('short', '0.01', '0.01', { contextWindow: 2048 });
    const unknownModalities = model('blank', '0.001', '0.001', {
      inputModalities: [],
      outputModalities: [],
    });
    const pool = [imageMaker, guard, shortContext, unknownModalities, ...TEXT];
    const loose = (needs: Needs) => (needs.openWeights ? pool.filter((c) => c.openWeights) : pool);
    const run = (ids: string[], extra: Partial<ProjectBrief> = {}) => {
      const b = brief(ids, { sensitiveData: { value: true, origin: 'stated' }, ...extra });
      return buildBlueprint({ brief: b, components: decompose(b), candidates: loose, now });
    };
    const modelFor = (bp: ReturnType<typeof run>, profile: string, capability: string) =>
      option(bp, profile)?.choices.find((c) => c.capability === capability)?.model?.modelKey;

    it('text work never gets an image model, a safety filter or a model with unknown abilities', () => {
      const bp = run(['recommendations']);
      expect(modelFor(bp, 'cheapest', 'recommendations')).toBe('short');
      expect(modelFor(bp, 'private', 'recommendations')).toBe('open');
    });

    it('a model must fit one call’s text: a 2,048-token model is not used for 4,000-token documents', () => {
      const bp = run(['summarization', 'code_generation']);
      // code generation needs 3,000 in + 1,500 out per call, so the shared model must hold 4,500.
      expect(modelFor(bp, 'cheapest', 'code_generation')).toBe('tiny');
    });

    it('a safety filter may still be chosen for moderation, the job it is built for', () => {
      expect(modelFor(run(['moderation']), 'private', 'moderation')).toBe(
        'llama-prompt-guard-2-22m',
      );
    });

    it('shows a readable name, not a provider path', () => {
      const images = run(['image_generation']);
      const chosen = option(images, 'cheapest')?.choices.find(
        (c) => c.capability === 'image_generation',
      );
      expect(chosen?.model?.displayName).toBe('SSD-1B');
      expect(chosen?.why).not.toContain('accounts/');
    });
  });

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
    // huge costs about 55x tiny here, past the 10x limit; smart is exactly 10x (KI-102).
    expect(option(bp, 'capable')?.choices[0]?.model?.modelKey).toBe('smart');
    expect(option(bp, 'balanced')?.criterion).toMatch(/reasoning mode/);
  });

  it('most capable picks the largest model only within 10x the cheapest (KI-102)', () => {
    const b = brief(['summarization']);
    const pick = (pool: Candidate[]) =>
      option(
        buildBlueprint({ brief: b, components: decompose(b), candidates: () => pool, now }),
        'capable',
      )?.choices[0]?.model?.modelKey;
    expect(pick([smart, huge])).toBe('huge'); // about 5.5x smart: allowed
    expect(pick([tiny, smart, huge])).toBe('smart'); // about 55x tiny: not allowed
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

  describe('a model tested in ProofLab (use in my plan)', () => {
    const tested = { providerId: 'acme', modelKey: 'open', evidence: '5 of 5 correct' };
    const withTested = (ids: string[], preferred = tested) => {
      const b = brief(ids);
      return buildBlueprint({ brief: b, components: decompose(b), candidates, now, preferred });
    };

    it('adds a first option that uses the tested model for all language work, priced the same way', () => {
      const bp = withTested(['summarization', 'classification']);
      const first = bp.options[0];
      expect(first?.profiles[0]).toBe('tested');
      expect(first?.title).toBe('Tested on your examples');
      expect(first?.criterion).toContain('5 of 5 correct');
      expect(first?.profiles).toEqual(['tested']);
      expect(first?.choices.map((c) => c.model?.modelKey)).toEqual(['open', 'open']);
      // 10,000 calls: summarization 20M in × 0.20 + 3M out × 0.60 = 5.80;
      // classification 3M × 0.20 + 0.2M × 0.60 = 0.72
      expect(first?.monthlyUsd).toBe('6.520000000');
      // The other options are unchanged.
      expect(option(bp, 'cheapest')?.choices.map((c) => c.model?.modelKey)).toEqual([
        'tiny',
        'tiny',
      ]);
    });

    it('keeps the cheapest working model for parts the tested model cannot do', () => {
      const first = withTested(['image_understanding', 'summarization']).options[0];
      expect(first?.choices.map((c) => c.model?.modelKey)).toEqual(['vision', 'open']);
    });

    it('merges with another option that picks the same models', () => {
      const bp = withTested(['summarization'], { ...tested, modelKey: 'tiny' });
      const merged = bp.options[0];
      expect(merged?.profiles).toEqual(['tested', 'cheapest']);
      expect(merged?.title).toBe('Tested on your examples · Cheapest working');
      expect(bp.options.filter((o) => o.profiles.includes('cheapest'))).toHaveLength(1);
    });

    it('adds nothing when the tested model is not in the catalog or cannot do any part', () => {
      const plain = build(brief(['summarization']));
      const gone = withTested(['summarization'], { ...tested, modelKey: 'retired' });
      expect(gone.options).toEqual(plain.options);
      const imageOnly = withTested(['image_understanding'], { ...tested, modelKey: 'tiny' });
      expect(imageOnly.options.some((o) => o.profiles.includes('tested'))).toBe(false);
    });

    it('passes the evidence check', () => {
      const first = withTested(['summarization']).options[0];
      for (const c of first?.choices ?? []) {
        expect(
          checkGrounding(c.why, c.model ? [c.model.inputPerM, c.model.outputPerM] : []),
        ).toEqual([]);
      }
    });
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
