import type { ProjectBrief } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import {
  counterSystem,
  jobFromBrief,
  notesIn,
  pickApplicants,
  scoreCounter,
  withNotes,
} from './counter';

const model = (modelKey: string, outputPerM: string, releaseDate?: string) => ({
  providerId: 'openai',
  modelKey,
  inputPerM: '1',
  outputPerM,
  ...(releaseDate ? { releaseDate } : {}),
});
const keys = (models: { modelKey: string }[]) => models.map((m) => m.modelKey);

describe('who applies at the counter', () => {
  const recent = [
    model('mid', '5', '2026-09-01'),
    model('cheap', '1', '2026-08-01'),
    model('dear', '20', '2026-10-01'),
    model('low-mid', '3', '2026-07-01'),
  ];

  it('spreads the seats over price levels when the plan names nobody', () => {
    expect(new Set(keys(pickApplicants(recent, [], 3)))).toEqual(new Set(['cheap', 'dear', 'mid']));
  });

  it('seats the plan first, then fills with other price levels, never twice', () => {
    const picked = keys(pickApplicants(recent, [{ providerId: 'openai', modelKey: 'cheap' }], 3));
    expect(picked[0]).toBe('cheap');
    expect(new Set(picked).size).toBe(3);
    expect(picked).toContain('dear');
  });

  it('leaves out models too dear to chat with, even from the plan', () => {
    const pro = model('pro', '180', '2026-11-01');
    expect(
      keys(pickApplicants([...recent, pro], [{ providerId: 'openai', modelKey: 'pro' }], 3)),
    ).not.toContain('pro');
  });

  it('prefers recent models over old ones', () => {
    const old = Array.from({ length: 5 }, (_, i) => model(`old-${i}`, '0.1', '2023-01-01'));
    const fresh = Array.from({ length: 12 }, (_, i) => model(`new-${i}`, `${i + 2}`, '2026-01-01'));
    expect(keys(pickApplicants([...old, ...fresh], [], 3)).some((k) => k.startsWith('old'))).toBe(
      false,
    );
  });

  it('leaves out models made for one trade, unless the plan names them', () => {
    const special = model('astra-healthcare', '5', '2026-12-01');
    expect(keys(pickApplicants([...recent, special], [], 3))).not.toContain('astra-healthcare');
    expect(
      keys(
        pickApplicants(
          [...recent, special],
          [{ providerId: 'openai', modelKey: 'astra-healthcare' }],
          3,
        ),
      ),
    ).toContain('astra-healthcare');
  });

  it('compares makers when there is more than one to choose from', () => {
    const others = ['anthropic', 'google'].map((providerId) => ({
      ...model(`${providerId}-one`, '4', '2025-01-01'),
      providerId,
    }));
    const picked = pickApplicants([...recent, ...others], [], 3);
    expect(new Set(picked.map((m) => m.providerId)).size).toBe(3);
  });

  it('gives fewer seats when there are fewer models', () => {
    expect(pickApplicants(recent.slice(0, 1), [], 3)).toHaveLength(1);
    expect(pickApplicants([], [], 3)).toEqual([]);
  });
});

describe('what they are told', () => {
  const brief = {
    summary: 'A bot for a bakery.',
    capabilities: [],
    integrations: [],
    constraints: [{ value: 'Never discuss politics', origin: 'stated' }],
    skippedQuestions: [],
  } as ProjectBrief;

  it('describes the job from the brief, then adds the notes', () => {
    const system = counterSystem(jobFromBrief(brief), ['Closed on Mondays']);
    expect(system).toContain('A bot for a bakery.');
    expect(system).toContain('Never discuss politics');
    expect(system).toContain('- Closed on Mondays');
  });

  it('replaces the notes instead of stacking them, and reads them back', () => {
    const once = withNotes('Job', ['A']);
    const twice = withNotes(once, ['A', 'B']);
    expect(twice.match(/Follow every one/g)).toHaveLength(1);
    expect(notesIn(twice)).toEqual(['A', 'B']);
    expect(notesIn('Job')).toEqual([]);
    expect(withNotes(twice, [])).toBe('Job');
  });
});

describe('who gets the job', () => {
  const right = (costNano = 10n) => ({ status: 'done' as const, wrong: false, costNano });
  const wrong = (costNano = 10n) => ({ status: 'done' as const, wrong: true, costNano });
  const failed = { status: 'failed' as const, wrong: false, costNano: 0n };

  it('counts right first time and right at the end apart', () => {
    const { seats } = scoreCounter(
      [
        [[wrong(), right()], [right()]],
        [[right()], [wrong()]],
      ],
      2,
    );
    expect(seats[0]).toMatchObject({ first: 1, final: 2 });
    expect(seats[1]).toMatchObject({ first: 1, final: 1 });
  });

  it('gives a tie to the cheaper one, even if it needed teaching', () => {
    expect(scoreCounter([[[wrong(1n), right(1n)], [right(50n)]]], 2).winner).toBe(0);
  });

  it('prefers more right answers over a lower price', () => {
    expect(scoreCounter([[[wrong(1n)], [right(50n)]]], 2).winner).toBe(1);
  });

  it('never counts a missing answer as right, and hires nobody when all are wrong', () => {
    const { winner, seats } = scoreCounter([[[failed], [wrong()]]], 2);
    expect(winner).toBeNull();
    expect(seats[0]).toMatchObject({ first: 0, final: 0 });
  });

  it('judges the first real answer when the very first call failed', () => {
    expect(scoreCounter([[[failed, right()], [right()]]], 2).seats[0]).toMatchObject({
      first: 1,
      final: 1,
    });
  });

  it('prices an answer by the last attempt at each question', () => {
    expect(
      scoreCounter([[[wrong(900n), right(4n)]], [[right(6n)]]], 1).seats[0]?.perAnswerUsd,
    ).toBe('0.000000005');
  });
});
