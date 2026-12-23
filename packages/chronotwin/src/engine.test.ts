import { startingTwin, type TwinInputs } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import {
  averageHistory,
  bestLimits,
  forecast,
  partCost,
  partsOf,
  stressTest,
  suggestLimits,
  type TwinPart,
} from './engine';
import { outage, poissonQuantile, traffic } from './traffic';

const model = {
  providerId: 'acme',
  modelKey: 'small',
  displayName: 'Small',
  inputPerM: '1',
  outputPerM: '10',
  cachedInputPerM: '0.1',
};
const chat: TwinPart = {
  id: 'chat',
  name: 'Chat',
  capability: 'chat_assistant',
  callsPerMonth: 10_000,
  tokensIn: 1000,
  tokensOut: 200,
  model,
};
const sorting: TwinPart = { ...chat, id: 'sort', name: 'Sorting', capability: 'classification' };
const flat = (n: number) => ({ usual: n, worst: n });
/** Every behaviour exactly as the plan assumes. */
const neutral: TwinInputs = {
  demandPercent: flat(100),
  messages: flat(1),
  steps: flat(1),
  redoPercent: flat(0),
  lengthPercent: flat(100),
  stuckPer10k: flat(0),
  heavyPercent: flat(0),
  growthPercent: flat(0),
  peakHourPercent: 10,
  guards: {},
  limits: {},
};
const usual = {
  demandPercent: 100,
  messages: 1,
  steps: 1,
  redoPercent: 0,
  lengthPercent: 100,
  stuckPer10k: 0,
  heavyPercent: 0,
};
const at = (change: Partial<typeof usual>, guards: TwinInputs['guards'] = {}, part = chat) =>
  partCost(part, { ...usual, ...change }, guards, 30);
// The plan: 10,000 calls × (1,000 in at USD 1 + 200 out at USD 10 per million) = 10 + 20.
const PLAN = 30;

describe('one part, by hand', () => {
  it('costs what the plan says when nothing goes differently', () => {
    expect(at({})).toBeCloseTo(PLAN, 9);
  });

  it('resends earlier messages and their answers', () => {
    // Five messages: 0+1+2+3+4 earlier ones, 2 on average, each 100 + 200 tokens = 600 more in.
    expect(at({ messages: 5 })).toBeCloseTo(PLAN + 6, 9);
    // At most one earlier message: 0+1+1+1+1 over 5 = 0.8 × 300 = 240 more in.
    expect(at({ messages: 5 }, { maxHistory: 1 })).toBeCloseTo(PLAN + 2.4, 9);
    // A part that is not a conversation has no history to resend.
    expect(at({ messages: 5 }, {}, sorting)).toBeCloseTo(PLAN, 9);
  });

  it('sends everything again at each step of an agent', () => {
    // Three steps: 3 × 1,000 in + (0+1+2) × 500 brought back = 4,500 in; 200 + 2 × 100 out.
    expect(at({ steps: 3 })).toBeCloseTo(45 + 40, 9);
    expect(at({ steps: 3 }, { maxSteps: 1 })).toBeCloseTo(PLAN, 9);
    expect(at({ steps: 3 }, {}, sorting)).toBeCloseTo(PLAN, 9);
  });

  it('pays again for unusable answers, up to a retry limit', () => {
    expect(at({ redoPercent: 50 })).toBeCloseTo(PLAN * 2, 9);
    expect(at({ redoPercent: 50 }, { maxRedo: 1 })).toBeCloseTo(PLAN * 1.5, 9);
    expect(at({ redoPercent: 50 }, { maxRedo: 0 })).toBeCloseTo(PLAN, 9);
  });

  it('reuses only text already sent, at the cached price', () => {
    // 60% of 1,000 tokens repeat; all served from cache: 400 at USD 1 + 600 at USD 0.10.
    expect(at({}, { cachePercent: 100 })).toBeCloseTo(4 + 0.6 + 20, 9);
    const { cachedInputPerM: _, ...uncached } = model;
    expect(at({}, { cachePercent: 100 }, { ...chat, model: uncached })).toBeCloseTo(PLAN, 9);
  });

  it('cannot reuse history that is being trimmed', () => {
    const kept = at({ messages: 41 }, { cachePercent: 100 });
    const trimmed = at({ messages: 41 }, { cachePercent: 100, maxHistory: 39 });
    expect(trimmed).toBeGreaterThan(kept);
  });

  it('cuts answers off at a limit and stops stuck uses at the step limit', () => {
    expect(at({ lengthPercent: 200 }, { maxAnswerTokens: 200 })).toBeCloseTo(20 + 20, 9);
    // 1 in 100 uses goes round 50 times: 50,000 + 1,225 × 500 in, 200 + 49 × 100 out.
    const stuck = (50_000 + 612_500) / 1e6 + (5_100 * 10) / 1e6;
    expect(at({ stuckPer10k: 100 })).toBeCloseTo(0.99 * PLAN + 100 * stuck, 6);
    expect(at({ stuckPer10k: 100 }, { maxSteps: 5 })).toBeLessThan(at({ stuckPer10k: 100 }));
  });

  it('counts heavy users, and a daily limit holds them back', () => {
    // 30 uses a month is one a day; 10% use it 20 times as much: 0.9 + 0.1 × 20 = 2.9.
    expect(at({ heavyPercent: 10 })).toBeCloseTo(PLAN * 2.9, 9);
    expect(at({ heavyPercent: 10 }, { dailyUses: 5 })).toBeCloseTo(PLAN * 1.4, 9);
  });

  it('averages history over a conversation', () => {
    expect(averageHistory(1)).toBe(0);
    expect(averageHistory(5)).toBe(2);
    expect(averageHistory(5, 1)).toBeCloseTo(0.8);
    expect(averageHistory(5, 0)).toBe(0);
    expect(averageHistory(3, 10)).toBe(1);
  });
});

describe('ten thousand months', () => {
  const run = (inputs: TwinInputs, parts = [chat]) =>
    stressTest({ parts, inputs, usesPerPerson: 30 });

  it('equals the plan when every behaviour is as planned', () => {
    const result = run(neutral, [chat, sorting]);
    expect(Number(result.planUsd)).toBeCloseTo(60, 6);
    for (const figure of [result.normalUsd, result.badUsd, result.veryBadUsd, result.ceilingUsd]) {
      expect(Number(figure)).toBeCloseTo(60, 6);
    }
    expect(result.drivers).toEqual([]);
    expect(result.everyday).toEqual([]);
  });

  it('gives the same answer every time, in order', () => {
    const inputs = startingTwin({ usesTools: true });
    const a = run(inputs);
    expect(run(inputs)).toEqual(a);
    const figures = [a.normalUsd, a.badUsd, a.veryBadUsd, a.ceilingUsd].map(Number);
    expect(figures).toEqual([...figures].sort((x, y) => x - y));
    expect(a.histogram.reduce((sum, b) => sum + b.months, 0)).toBe(10_000);
  });

  it('draws from the triangle it describes', () => {
    // Only demand moves: a triangle from 50 to 200 with its peak at 100. Its median and its
    // ninetieth percentile are 200 − √((1 − p) × 150 × 100).
    const demand = run({ ...neutral, demandPercent: { usual: 100, worst: 200 } });
    const exact = (p: number) => ((200 - Math.sqrt((1 - p) * 15_000)) / 100) * PLAN;
    expect(Number(demand.normalUsd) / exact(0.5)).toBeCloseTo(1, 1);
    expect(Number(demand.badUsd) / exact(0.9)).toBeCloseTo(1, 1);
    expect(Number(demand.ceilingUsd)).toBeCloseTo(PLAN * 2, 6);
  });

  it('names what pushes the bill up, dearest first', () => {
    const result = run({
      ...neutral,
      demandPercent: { usual: 100, worst: 200 },
      redoPercent: { usual: 0, worst: 20 },
      messages: flat(5),
    });
    expect(result.drivers.map((d) => d.factor)).toEqual(['demandPercent', 'redoPercent']);
    expect(Number(result.drivers[0]?.extraUsd)).toBeCloseTo(36, 6);
    // Resending the conversation happens every month: it is why a normal month is above the plan.
    expect(result.everyday).toEqual([{ factor: 'messages', extraUsd: '6.000000000' }]);
  });

  it('stops at the monthly cap and says when a bad month runs out', () => {
    const capped = run({
      ...neutral,
      demandPercent: flat(200),
      guards: { monthlyCapUsd: 30 },
    });
    expect(Number(capped.badUsd)).toBeCloseTo(30, 6);
    expect(capped.cap).toEqual({ monthsHitPercent: 100, badMonthDay: 15 });
    expect(run(neutral).cap).toBeNull();
  });

  it('says how often a budget is broken', () => {
    const over = stressTest({
      parts: [chat],
      inputs: { ...neutral, demandPercent: flat(200) },
      usesPerPerson: 30,
      budgetUsd: 40,
    });
    expect(over.overBudgetPercent).toBe(100);
    expect(run(neutral).overBudgetPercent).toBeNull();
  });

  it('has nothing to say about a plan with no priced model', () => {
    expect(run(startingTwin({ usesTools: true }), []).normalUsd).toBe('0.000000000');
  });
});

describe('limits worth building in', () => {
  const inputs = startingTwin({ usesTools: true });
  const input = { parts: [chat], inputs, usesPerPerson: 30 };

  it('ranks them by what they save in a bad month, and each one really saves it', () => {
    const limits = suggestLimits(input);
    expect(limits.length).toBeGreaterThanOrEqual(5);
    const saves = limits.map((l) => Number(l.savesUsd));
    expect(saves).toEqual([...saves].sort((a, b) => b - a));
    const before = Number(stressTest(input).badUsd);
    for (const limit of limits) {
      const after = stressTest({
        ...input,
        inputs: { ...inputs, guards: { [limit.guard]: limit.value } },
      });
      expect(before - Number(after.badUsd)).toBeCloseTo(Number(limit.savesUsd), 6);
      expect(Number(limit.savesUsd)).toBeGreaterThan(0);
    }
  });

  it('measures a limit already on by what switching it off would cost', () => {
    const on = { ...input, inputs: { ...inputs, guards: { maxSteps: 4 } } };
    const steps = suggestLimits(on).find((l) => l.guard === 'maxSteps');
    expect(steps).toMatchObject({ on: true, value: 4 });
    expect(Number(steps?.savesUsd)).toBeCloseTo(
      Number(stressTest(input).badUsd) - Number(stressTest(on).badUsd),
      6,
    );
  });

  it('puts together the limits that help beside each other, and keeps the cap', () => {
    // Long chats: trimming them would stop the cache from working, so only one of the two is kept.
    const long = {
      ...input,
      inputs: { ...inputs, messages: { usual: 20, worst: 60 }, guards: { monthlyCapUsd: 5000 } },
    };
    const guards = bestLimits(long);
    expect(guards.monthlyCapUsd).toBe(5000);
    const bad = (chosen: TwinInputs['guards']) =>
      Number(stressTest({ ...long, inputs: { ...long.inputs, guards: chosen } }).badUsd);
    for (const guard of Object.keys(guards) as (keyof typeof guards)[]) {
      if (guard === 'monthlyCapUsd') continue;
      const { [guard]: _, ...without } = guards;
      expect(bad(guards), guard).toBeLessThanOrEqual(bad(without));
    }
    expect(bad(guards)).toBeLessThan(bad({}) / 2);
  });

  it('leaves out limits that would change nothing', () => {
    const names = suggestLimits({ ...input, parts: [sorting] }).map((l) => l.guard);
    expect(names).not.toContain('maxSteps');
    expect(names).not.toContain('maxHistory');
    const { cachedInputPerM: _, ...uncached } = model;
    const without = suggestLimits({ ...input, parts: [{ ...chat, model: uncached }] });
    expect(without.map((l) => l.guard)).not.toContain('cachePercent');
    expect(suggestLimits({ ...input, inputs: neutral, parts: [sorting] })).toMatchObject([
      { guard: 'cachePercent' },
    ]);
  });
});

describe('the next twelve months', () => {
  it('grows from the first month and says when the budget is crossed', () => {
    const result = forecast({
      parts: [chat],
      inputs: { ...neutral, growthPercent: flat(10) },
      usesPerPerson: 30,
      people: 1000,
      budgetUsd: 40,
    });
    expect(result.months).toHaveLength(12);
    expect(Number(result.months[0]?.usualUsd)).toBeCloseTo(30, 6);
    expect(Number(result.months[11]?.usualUsd)).toBeCloseTo(30 * 1.1 ** 11, 5);
    expect(result.months[11]?.people).toBe(2853);
    // 30 × 1.1³ = 39.93; the fifth month is the first above 40.
    expect(result.crossesBudget).toEqual({ usual: 5, bad: 5 });
    expect(Number(result.yearUsd.usual)).toBeCloseTo((30 * (1.1 ** 12 - 1)) / 0.1, 4);
  });
});

describe('busy minutes and outages', () => {
  const base = { parts: [chat], inputs: neutral, usesPerPerson: 30, people: 1000 };

  it('works out the busiest hour from the month', () => {
    // 10,000 calls a month, a tenth of a day in one hour: 10,000 / 30 / 10 / 60 a minute.
    const [acme] = traffic({ ...base, spike: 1 });
    expect(acme?.requestsPerMinute).toBeCloseTo(0.5556, 3);
    expect(acme?.tokensPerMinute).toBeCloseTo(666.7, 0);
    expect(acme?.status).toBe('unknown');
    const [busy] = traffic({ ...base, spike: 100 });
    expect(busy?.requestsPerMinute).toBeCloseTo(55.56, 1);
  });

  it('compares it with the limits the person typed', () => {
    const limited = (requestsPerMinute: number, spike: number) =>
      traffic({
        ...base,
        spike,
        inputs: { ...neutral, limits: { acme: { requestsPerMinute } } },
      })[0];
    expect(limited(100, 1)).toMatchObject({ status: 'ok', peopleAtLimit: 180_000 });
    expect(limited(60, 100)?.status).toBe('tight');
    const over = limited(28, 100);
    expect(over?.status).toBe('over');
    expect(over?.refusedPercent).toBe(50);
  });

  it('knows how unlucky a minute can be', () => {
    expect(poissonQuantile(0, 0.999)).toBe(0);
    expect(poissonQuantile(1, 0.999)).toBe(5);
    expect(poissonQuantile(10, 0.999)).toBe(21);
    expect(Math.abs(poissonQuantile(10_000, 0.999) - 10_309)).toBeLessThan(5);
  });

  it('says what stops when a provider is down, and what a backup would cost', () => {
    const other = {
      ...chat,
      model: { ...model, providerId: 'other', displayName: 'Other', inputPerM: '2' },
    };
    const [alone] = outage({ ...base, hours: 3, alternatives: [] });
    expect(alone).toMatchObject({ providerId: 'acme', parts: ['Chat'], uses: 100, backups: [] });
    const [covered] = outage({ ...base, hours: 3, alternatives: [[other], [chat]] });
    // 100 uses × 1,000 tokens at one dollar a million more.
    expect(covered?.backups).toEqual([
      { part: 'Chat', displayName: 'Other', providerId: 'other', extraUsd: '0.100000000' },
    ]);
  });
});

describe('partsOf', () => {
  it('takes only the priced parts of an option', () => {
    const base = {
      componentId: 'a',
      capability: 'summarization' as const,
      componentName: 'Summaries',
      verdict: 'ai_needed' as const,
      why: '',
      callsPerMonth: 10,
      tokensInPerCall: 1,
      tokensOutPerCall: 2,
      monthlyUsd: null,
    };
    const parts = partsOf({
      choices: [
        { ...base, kind: 'model', model: { ...model, offeringId: 'x', stale: false } },
        { ...base, componentId: 'b', kind: 'gap', model: null },
      ],
    });
    expect(parts).toMatchObject([{ id: 'a', name: 'Summaries', tokensIn: 1, tokensOut: 2 }]);
  });
});
