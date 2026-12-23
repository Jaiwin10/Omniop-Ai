import {
  type BlueprintOption,
  type CapabilityId,
  TWIN_ASSUMPTIONS,
  TWIN_FACTORS,
  TWIN_LIMITS,
  type TwinFactor,
  type TwinGuard,
  type TwinGuards,
  type TwinInputs,
  type TwinRange,
} from '@omniop/contracts';

/** How many possible months are played through. */
export const MONTHS = 10_000;
const DAYS = 30;
const MILLION = 1_000_000;
const A = TWIN_ASSUMPTIONS;
/** Amounts closer than this are the same amount. */
const NOTHING = 1e-9;

/** Parts that hold a conversation, and parts that may work in several steps. */
const CONVERSES = new Set<CapabilityId>(['chat_assistant']);
const WORKS_IN_STEPS = new Set<CapabilityId>(['chat_assistant', 'code_generation']);

export type TwinModel = {
  providerId: string;
  modelKey: string;
  displayName: string;
  inputPerM: string;
  outputPerM: string;
  cachedInputPerM?: string | undefined;
};
/** One part of a plan that calls a priced model, as the plan assumes it. */
export type TwinPart = {
  id: string;
  name: string;
  capability: CapabilityId;
  callsPerMonth: number;
  tokensIn: number;
  tokensOut: number;
  model: TwinModel;
};
export type Behaviour = Record<TwinFactor, number>;
export type Setup = { parts: TwinPart[]; inputs: TwinInputs; usesPerPerson: number };

/** An amount as the rest of Omniop writes it: US dollars with nine decimals. */
export const usd = (amount: number) => Math.max(0, amount).toFixed(9);

export function partsOf(option: Pick<BlueprintOption, 'choices'>): TwinPart[] {
  return option.choices.flatMap((c) =>
    c.kind === 'model' && c.model
      ? [
          {
            id: c.componentId,
            name: c.componentName,
            capability: c.capability,
            callsPerMonth: c.callsPerMonth,
            tokensIn: c.tokensInPerCall,
            tokensOut: c.tokensOutPerCall,
            model: c.model,
          },
        ]
      : [],
  );
}

/** Which behaviours can move the bill of these parts at all. */
export function relevantFactors(parts: TwinPart[]): TwinFactor[] {
  const steps = parts.some((p) => WORKS_IN_STEPS.has(p.capability));
  return TWIN_FACTORS.filter((f) => {
    if (f === 'messages') return parts.some((p) => CONVERSES.has(p.capability));
    return f === 'steps' || f === 'stuckPer10k' ? steps : true;
  });
}

/** How many earlier messages go along with each one, on average over a conversation. */
export function averageHistory(messages: number, keep = Number.POSITIVE_INFINITY): number {
  const before = messages - 1;
  if (before <= keep) return before / 2;
  return ((keep * (keep + 1)) / 2 + keep * (before - keep)) / messages;
}

/** How many times one call is made on average when a share of answers must be asked for again. */
export function attempts(redoPercent: number, maxRedo?: number): number {
  const again = redoPercent / 100;
  return maxRedo === undefined ? 1 / (1 - again) : (1 - again ** (maxRedo + 1)) / (1 - again);
}

/** How the month's uses compare with the plan's once heavy users and a daily limit count. */
function usesPerPlanned(heavyPercent: number, usesPerPerson: number, dailyUses?: number): number {
  const daily = usesPerPerson / DAYS;
  const limit = dailyUses ?? Number.POSITIVE_INFINITY;
  const heavy = heavyPercent / 100;
  return (
    ((1 - heavy) * Math.min(daily, limit) + heavy * Math.min(daily * A.heavyTimes, limit)) / daily
  );
}

/** Tokens one use sends and writes, and how many of those sent a cache could reuse. */
export function useTokens(part: TwinPart, b: Behaviour, guards: TwinGuards, steps: number) {
  const length = b.lengthPercent / 100;
  const input = part.tokensIn * length;
  const answer = Math.min(
    part.tokensOut * length,
    guards.maxAnswerTokens ?? Number.POSITIVE_INFINITY,
  );
  const converses = CONVERSES.has(part.capability);
  const earlier = converses ? averageHistory(b.messages, guards.maxHistory) : 0;
  const history = earlier * (A.messageTokens + answer);
  // Trimming moves the start of the conversation, so what follows no longer matches the cache.
  const trimmed = guards.maxHistory !== undefined && b.messages - 1 > guards.maxHistory;
  const first = input + history;
  const fresh = input * (1 - A.fixedPercent / 100) + (trimmed ? history : 0);
  const sent = steps * first + ((steps * (steps - 1)) / 2) * A.stepTokens;
  return {
    sent,
    written: answer + (steps - 1) * Math.min(A.stepWritten, answer),
    // Everything but what is new at the first step, and what each later step brings back.
    repeated: Math.max(0, sent - fresh - (steps - 1) * A.stepTokens),
  };
}

/** Steps an ordinary use and a stuck one take. */
export function stepsOf(part: TwinPart, b: Behaviour, guards: TwinGuards) {
  if (!WORKS_IN_STEPS.has(part.capability)) return { ordinary: 1, stuck: 1, stuckShare: 0 };
  const limit = guards.maxSteps ?? Number.POSITIVE_INFINITY;
  const ordinary = Math.min(b.steps, limit);
  return {
    ordinary,
    stuck: Math.max(ordinary, Math.min(A.stuckSteps, limit)),
    stuckShare: b.stuckPer10k / 10_000,
  };
}

/** What one part costs in a month that behaves this way, in US dollars. */
export function partCost(
  part: TwinPart,
  b: Behaviour,
  guards: TwinGuards,
  usesPerPerson: number,
): number {
  const { model } = part;
  const inPrice = Number(model.inputPerM);
  const outPrice = Number(model.outputPerM);
  const cachedPrice = Math.min(inPrice, Number(model.cachedInputPerM ?? inPrice));
  const reuse = (guards.cachePercent ?? 0) / 100;
  const costOf = (steps: number) => {
    const t = useTokens(part, b, guards, steps);
    return t.sent * inPrice - t.repeated * reuse * (inPrice - cachedPrice) + t.written * outPrice;
  };
  const { ordinary, stuck, stuckShare } = stepsOf(part, b, guards);
  const perUse =
    stuckShare > 0
      ? (1 - stuckShare) * costOf(ordinary) + stuckShare * costOf(stuck)
      : costOf(ordinary);
  return (
    (part.callsPerMonth *
      (b.demandPercent / 100) *
      usesPerPlanned(b.heavyPercent, usesPerPerson, guards.dailyUses) *
      attempts(b.redoPercent, guards.maxRedo) *
      perUse) /
    MILLION
  );
}

const total = (setup: Setup, b: Behaviour, guards = setup.inputs.guards) =>
  setup.parts.reduce((sum, p) => sum + partCost(p, b, guards, setup.usesPerPerson), 0);

/** Exactly what the plan assumes: one clean call per use. */
const AS_PLANNED: Behaviour = {
  demandPercent: 100,
  messages: 1,
  steps: 1,
  redoPercent: 0,
  lengthPercent: 100,
  stuckPer10k: 0,
  heavyPercent: 0,
};
export const behaviourAt = (inputs: TwinInputs, at: keyof TwinRange): Behaviour =>
  Object.fromEntries(TWIN_FACTORS.map((f) => [f, inputs[f][at]])) as Behaviour;

// ── The months ──────────────────────────────────────────────────────────────────────────────────

/** A small, well-known generator (mulberry32): the same months for everyone, every time. */
function generator(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
const COLUMNS = TWIN_FACTORS.length + 1;
let luck: Float64Array | null = null;
/** One fixed table of chances: a comparison never differs because of luck. */
function chances(): Float64Array {
  if (luck) return luck;
  const next = generator(20_261_223);
  luck = Float64Array.from({ length: MONTHS * COLUMNS }, next);
  return luck;
}

/** A value from a triangle between `low` and `high` with its peak at `peak`. */
export function triangle(chance: number, low: number, peak: number, high: number): number {
  if (high <= low) return peak;
  const turn = (peak - low) / (high - low);
  return chance < turn
    ? low + Math.sqrt(chance * (high - low) * (peak - low))
    : high - Math.sqrt((1 - chance) * (high - low) * (high - peak));
}
/** The best a month can be: half way from usual to the least possible. */
const bestOf = (f: TwinFactor, { usual, worst }: TwinRange) => {
  if (usual === worst) return usual;
  const least = f === 'messages' || f === 'steps' ? TWIN_LIMITS[f].min : 0;
  return (usual + least) / 2;
};

/** What each month costs before any monthly cap, in the order the months were drawn. */
function drawMonths(setup: Setup): Float64Array {
  const table = chances();
  const { inputs } = setup;
  const spans = TWIN_FACTORS.map((f) => ({ f, low: bestOf(f, inputs[f]), ...inputs[f] }));
  const costs = new Float64Array(MONTHS);
  const month = { ...AS_PLANNED };
  for (let i = 0; i < MONTHS; i++) {
    for (let k = 0; k < spans.length; k++) {
      const s = spans[k] as (typeof spans)[number];
      month[s.f] = triangle(table[i * COLUMNS + k] ?? 0.5, s.low, s.usual, s.worst);
    }
    costs[i] = total(setup, month);
  }
  return costs;
}
const at = (sorted: Float64Array, share: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;
const capped = (cost: number, cap?: number) => Math.min(cost, cap ?? Number.POSITIVE_INFINITY);

export type Extra = { factor: TwinFactor; extraUsd: string };
export type StressResult = {
  /** The plan's own figure: every behaviour as it assumes. */
  planUsd: string;
  /** Half of all months cost less than this. */
  normalUsd: string;
  /** One month in ten costs more. */
  badUsd: string;
  /** One month in a hundred costs more. */
  veryBadUsd: string;
  /** Every behaviour at its worst in the same month. */
  ceilingUsd: string;
  /** Why even a usual month differs from the plan, dearest first. */
  everyday: Extra[];
  /** What each behaviour adds when it alone goes badly, dearest first. */
  drivers: Extra[];
  histogram: { fromUsd: number; toUsd: number; months: number }[];
  /** How often the monthly stop is reached, and the day it is reached in a bad month. */
  cap: { monthsHitPercent: number; badMonthDay: number | null } | null;
  /** Share of months that break the budget, or null without one. */
  overBudgetPercent: number | null;
};

const BINS = 32;

export function stressTest(setup: Setup & { budgetUsd?: number | undefined }): StressResult {
  const { inputs } = setup;
  const cap = inputs.guards.monthlyCapUsd;
  const sorted = drawMonths(setup).sort();
  const usual = behaviourAt(inputs, 'usual');
  const usualCost = total(setup, usual);
  const plan = total(setup, AS_PLANNED, {});
  const planned = total(setup, AS_PLANNED);
  const extras = (cost: (f: TwinFactor) => number): Extra[] =>
    TWIN_FACTORS.map((factor) => ({ factor, extra: cost(factor) }))
      .filter((d) => d.extra > NOTHING)
      .sort((a, b) => b.extra - a.extra)
      .map((d) => ({ factor: d.factor, extraUsd: usd(d.extra) }));

  // The dearest hundredth is one long tail: it goes in the last bar, so the rest stays readable.
  const low = capped(sorted[0] ?? 0, cap);
  const high = capped(at(sorted, 0.99), cap);
  const width = (high - low) / BINS;
  const counts = new Array<number>(width > NOTHING ? BINS : 1).fill(0);
  for (const cost of sorted) {
    const bin = width > NOTHING ? Math.floor((capped(cost, cap) - low) / width) : 0;
    const index = Math.min(counts.length - 1, bin);
    counts[index] = (counts[index] ?? 0) + 1;
  }
  const over = (limit: number) =>
    Math.round((sorted.filter((cost) => cost > limit + NOTHING).length / MONTHS) * 100);
  const bad = at(sorted, 0.9);

  return {
    planUsd: usd(plan),
    normalUsd: usd(capped(at(sorted, 0.5), cap)),
    badUsd: usd(capped(bad, cap)),
    veryBadUsd: usd(capped(at(sorted, 0.99), cap)),
    ceilingUsd: usd(capped(total(setup, behaviourAt(inputs, 'worst')), cap)),
    everyday: extras((f) => total(setup, { ...AS_PLANNED, [f]: usual[f] }) - planned),
    drivers: extras((f) => total(setup, { ...usual, [f]: inputs[f].worst }) - usualCost),
    histogram: counts.map((months, i) => ({
      fromUsd: low + i * width,
      toUsd: low + (i + 1) * width,
      months,
    })),
    cap:
      cap === undefined
        ? null
        : {
            monthsHitPercent: over(cap),
            badMonthDay: bad > cap ? Math.max(1, Math.floor((DAYS * cap) / bad)) : null,
          },
    overBudgetPercent:
      setup.budgetUsd === undefined
        ? null
        : cap !== undefined && cap <= setup.budgetUsd
          ? 0
          : over(setup.budgetUsd),
  };
}

// ── Limits ──────────────────────────────────────────────────────────────────────────────────────

export type LimitGuard = Exclude<TwinGuard, 'monthlyCapUsd'>;
export type LimitAdvice = {
  guard: LimitGuard;
  value: number;
  on: boolean;
  /** What it takes off a bad month (1 in 10), with every other limit as it is now. */
  savesUsd: string;
};

/** Where each limit starts: loose enough that a usual use never meets it. */
function startingLimits({ parts, inputs, usesPerPerson }: Setup): Record<LimitGuard, number> {
  const longest =
    Math.max(0, ...parts.map((p) => p.tokensOut)) * (inputs.lengthPercent.usual / 100);
  return {
    maxSteps: Math.min(100, Math.ceil(inputs.steps.usual) + 2),
    maxRedo: 1,
    maxHistory: Math.max(6, Math.ceil(inputs.messages.usual)),
    cachePercent: 70,
    maxAnswerTokens: Math.max(50, Math.ceil((longest * 1.25) / 50) * 50),
    dailyUses: Math.max(5, Math.ceil((usesPerPerson / DAYS) * 5)),
  };
}

/** Every limit that would lower a bad month, or already does, the biggest saving first. */
export function suggestLimits(setup: Setup): LimitAdvice[] {
  const { guards } = setup.inputs;
  const { monthlyCapUsd: _cap, ...limits } = guards;
  // A monthly cap would hide what a limit saves, so savings are measured without it.
  const badWith = (chosen: TwinGuards) =>
    at(drawMonths({ ...setup, inputs: { ...setup.inputs, guards: chosen } }).sort(), 0.9);
  const now = badWith(limits);
  const start = startingLimits(setup);
  return (Object.keys(start) as LimitGuard[])
    .map((guard) => {
      const on = limits[guard] !== undefined;
      const value = limits[guard] ?? start[guard];
      const { [guard]: _off, ...without } = limits;
      const saves = on ? badWith(without) - now : now - badWith({ ...limits, [guard]: value });
      return { guard, value, on, saves };
    })
    .filter((l) => l.on || l.saves > NOTHING)
    .sort((a, b) => b.saves - a.saves)
    .map(({ saves, ...l }) => ({ ...l, savesUsd: usd(saves) }));
}

/**
 * The limits that together bring a bad month down furthest: each is added, dearest cause first, only
 * if it still helps beside the ones before it. A monthly cap the person set stays as it is.
 */
export function bestLimits(setup: Setup): TwinGuards {
  const { monthlyCapUsd } = setup.inputs.guards;
  const withLimits = (guards: TwinGuards): Setup => ({
    ...setup,
    inputs: { ...setup.inputs, guards },
  });
  let chosen: TwinGuards = {};
  let bad = at(drawMonths(withLimits({})).sort(), 0.9);
  for (const { guard, value } of suggestLimits(withLimits({}))) {
    const next = { ...chosen, [guard]: value };
    const after = at(drawMonths(withLimits(next)).sort(), 0.9);
    if (after < bad - NOTHING) {
      chosen = next;
      bad = after;
    }
  }
  return monthlyCapUsd === undefined ? chosen : { ...chosen, monthlyCapUsd };
}

// ── The next twelve months ──────────────────────────────────────────────────────────────────────

export type ForecastMonth = {
  month: number;
  people: number;
  lowUsd: string;
  usualUsd: string;
  badUsd: string;
};
export type Forecast = {
  months: ForecastMonth[];
  yearUsd: { usual: string; bad: string };
  /** The first month above the budget, usually and in a bad case; null when none of the twelve is. */
  crossesBudget: { usual: number | null; bad: number | null } | null;
};

/** The same months, growing: a tenth of cases are below `low`, half below `usual`, a tenth above `bad`. */
export function forecast(
  setup: Setup & { people: number; budgetUsd?: number | undefined },
): Forecast {
  const { growthPercent, guards } = setup.inputs;
  const costs = drawMonths(setup);
  const table = chances();
  const slowest =
    growthPercent.usual === growthPercent.worst
      ? growthPercent.usual
      : growthPercent.usual - Math.abs(growthPercent.usual) / 2;
  const growth = Float64Array.from(
    costs,
    (_, i) =>
      1 +
      triangle(
        table[i * COLUMNS + COLUMNS - 1] ?? 0.5,
        slowest,
        growthPercent.usual,
        growthPercent.worst,
      ) /
        100,
  );
  const months = Array.from({ length: 12 }, (_, m) => {
    const sorted = costs
      .map((cost, i) => capped(cost * (growth[i] ?? 1) ** m, guards.monthlyCapUsd))
      .sort();
    return {
      month: m + 1,
      people: Math.round(setup.people * (1 + growthPercent.usual / 100) ** m),
      low: at(sorted, 0.1),
      usual: at(sorted, 0.5),
      bad: at(sorted, 0.9),
    };
  });
  const crossing = (key: 'usual' | 'bad') =>
    months.find((m) => m[key] > (setup.budgetUsd ?? 0) + NOTHING)?.month ?? null;
  const sum = (key: 'usual' | 'bad') => usd(months.reduce((all, m) => all + m[key], 0));
  return {
    months: months.map((m) => ({
      month: m.month,
      people: m.people,
      lowUsd: usd(m.low),
      usualUsd: usd(m.usual),
      badUsd: usd(m.bad),
    })),
    yearUsd: { usual: sum('usual'), bad: sum('bad') },
    crossesBudget:
      setup.budgetUsd === undefined ? null : { usual: crossing('usual'), bad: crossing('bad') },
  };
}
