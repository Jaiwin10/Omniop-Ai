import {
  attempts,
  type Behaviour,
  behaviourAt,
  partCost,
  type Setup,
  stepsOf,
  type TwinPart,
  usd,
  useTokens,
} from './engine';

const DAYS = 30;

/** The number of arrivals a minute stays at or below with this probability, when `mean` is usual. */
export function poissonQuantile(mean: number, share: number): number {
  if (mean <= 0) return 0;
  // Far from zero the curve is a bell, and adding up its terms would underflow.
  if (mean > 500) return Math.ceil(mean + 3.0902 * Math.sqrt(mean));
  let term = Math.exp(-mean);
  let sum = term;
  let k = 0;
  while (sum < share && k < 10_000) {
    k += 1;
    term *= mean / k;
    sum += term;
  }
  return k;
}

/** Uses, calls and tokens of one part in a month with these behaviours. */
function load(part: TwinPart, setup: Setup, b: Behaviour) {
  const { guards } = setup.inputs;
  const steps = stepsOf(part, b, guards).ordinary;
  const tries = attempts(b.redoPercent, guards.maxRedo);
  const uses = part.callsPerMonth * (b.demandPercent / 100);
  const tokens = useTokens(part, b, guards, steps);
  return { uses, callsPerUse: steps * tries, tokensPerUse: (tokens.sent + tokens.written) * tries };
}

const byProvider = (parts: TwinPart[]) => [...new Set(parts.map((p) => p.model.providerId))];

export type TrafficView = {
  providerId: string;
  /** Averages over the busiest hour. */
  requestsPerMinute: number;
  tokensPerMinute: number;
  /** One minute in a thousand of that hour is busier than this. */
  busiestRequests: number;
  busiestTokens: number;
  /** ok: even the busiest minute fits · tight: only the average does · over · unknown: no limit typed. */
  status: 'ok' | 'tight' | 'over' | 'unknown';
  /** Share of the busiest hour's calls that would be refused. */
  refusedPercent: number;
  /** How many people the typed limits carry, at the same habits. */
  peopleAtLimit: number | null;
};

/** The busiest hour of an ordinary day, `spike` times over, against the limits the person typed. */
export function traffic(setup: Setup & { people: number; spike: number }): TrafficView[] {
  const { inputs, parts, people, spike } = setup;
  const usual = behaviourAt(inputs, 'usual');
  const perMinute = (inputs.peakHourPercent / 100 / 60 / DAYS) * spike;
  return byProvider(parts).map((providerId) => {
    let requests = 0;
    let tokens = 0;
    let busiestRequests = 0;
    let busiestTokens = 0;
    for (const part of parts) {
      if (part.model.providerId !== providerId) continue;
      const l = load(part, setup, usual);
      const uses = l.uses * perMinute;
      const unlucky = poissonQuantile(uses, 0.999);
      requests += uses * l.callsPerUse;
      tokens += uses * l.tokensPerUse;
      busiestRequests += unlucky * l.callsPerUse;
      busiestTokens += unlucky * l.tokensPerUse;
    }
    const limit = inputs.limits[providerId];
    const pairs = [
      { limit: limit?.requestsPerMinute, average: requests, busiest: busiestRequests },
      { limit: limit?.tokensPerMinute, average: tokens, busiest: busiestTokens },
    ].flatMap((p) => (p.limit === undefined ? [] : [{ ...p, limit: p.limit }]));
    const used = Math.max(0, ...pairs.map((p) => p.average / p.limit));
    const fits = pairs.every((p) => p.busiest <= p.limit);
    return {
      providerId,
      requestsPerMinute: requests,
      tokensPerMinute: tokens,
      busiestRequests: Math.ceil(busiestRequests),
      busiestTokens: Math.ceil(busiestTokens),
      status: pairs.length === 0 ? 'unknown' : used > 1 ? 'over' : fits ? 'ok' : 'tight',
      refusedPercent: used > 1 ? Math.round((1 - 1 / used) * 100) : 0,
      // Rounded to a hundredth of a person first, so 180,000 never reads 179,999.
      peopleAtLimit: used > 0 ? Math.floor(Math.round((people / used) * 100) / 100) : null,
    };
  });
}

export type OutageView = {
  providerId: string;
  /** The parts that stop working. */
  parts: string[];
  /** Uses that would fail with no backup. */
  uses: number;
  /** For each part another option covers with a different provider: what switching would add. */
  backups: { part: string; providerId: string; displayName: string; extraUsd: string }[];
};

/**
 * Each provider being down for some of a day's busiest hours. `alternatives` are the parts of the
 * plan's other options: models already found fit for the same work.
 */
export function outage(setup: Setup & { hours: number; alternatives: TwinPart[][] }): OutageView[] {
  const { inputs, parts, hours, alternatives, usesPerPerson } = setup;
  const usual = behaviourAt(inputs, 'usual');
  const share = Math.min(1, hours * (inputs.peakHourPercent / 100)) / DAYS;
  return byProvider(parts).map((providerId) => {
    const down = parts.filter((p) => p.model.providerId === providerId);
    return {
      providerId,
      parts: down.map((p) => p.name),
      uses: Math.round(down.reduce((sum, p) => sum + load(p, setup, usual).uses * share, 0)),
      backups: down.flatMap((part) => {
        const cost = (p: TwinPart) => partCost(p, usual, inputs.guards, usesPerPerson) * share;
        const [best] = alternatives
          .flat()
          .filter((p) => p.id === part.id && p.model.providerId !== providerId)
          .sort((a, b) => cost(a) - cost(b));
        return best
          ? [
              {
                part: part.name,
                providerId: best.model.providerId,
                displayName: best.model.displayName,
                extraUsd: usd(cost(best) - cost(part)),
              },
            ]
          : [];
      }),
    };
  });
}
