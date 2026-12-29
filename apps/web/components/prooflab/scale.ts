import type { Assumption, ProofRun } from '@omniop/contracts';
import { fromNano, toNano } from '@omniop/spend/money';

type Summary = ProofRun['summary'][number];

export type Volume = {
  /** AI calls a month for this task: people × uses per person, from the plan. */
  calls: number;
  people: number;
  uses: number;
  /** True when either figure is Omniop's assumption rather than the person's own. */
  assumed: boolean;
};

export type AtScale = {
  summary: Summary;
  /** What one call cost on average in this run, every attempt included. */
  perCallUsd: string;
  /** perCallUsd × calls, rounded up. */
  monthlyUsd: string;
  /** Calls a month expected to come out wrong, at this run's rate; rounded. */
  wrongPerMonth: number;
};

const number = (assumptions: Assumption[], id: string) => {
  const found = assumptions.find((a) => a.id === id);
  const value = found ? Number(found.value) : Number.NaN;
  return found && Number.isSafeInteger(value) && value > 0 ? { value, found } : null;
};

/** The plan's own audience figures, or null when the plan does not carry them. */
export function volumeOf(assumptions: Assumption[]): Volume | null {
  const people = number(assumptions, 'monthlyUsers');
  const uses = number(assumptions, 'requestsPerUserPerMonth');
  if (!people || !uses) return null;
  return {
    calls: people.value * uses.value,
    people: people.value,
    uses: uses.value,
    assumed: people.found.origin === 'assumed' || uses.found.origin === 'assumed',
  };
}

const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;

/**
 * Each model's measured cost and error rate, carried to a month of calls. Exact nano-dollar maths:
 * the average call is everything the model cost in the run over the calls it made, and the month
 * is that average times the calls, rounded up. Models that made no call are left out.
 */
export function atScale(run: ProofRun, calls: number): AtScale[] {
  return run.summary.flatMap((summary) => {
    const made = run.results.filter(
      (r) =>
        r.providerId === summary.providerId &&
        r.modelKey === summary.modelKey &&
        (r.status === 'done' || r.status === 'failed'),
    );
    if (made.length === 0) return [];
    const spent = made.reduce((sum, r) => sum + toNano(r.costUsd), 0n);
    const perCall = ceilDiv(spent, BigInt(made.length));
    // Answers never run (a stopped run) are neither right nor wrong.
    const wrong = made.length - summary.passed;
    return [
      {
        summary,
        perCallUsd: fromNano(perCall),
        monthlyUsd: fromNano(perCall * BigInt(calls)),
        wrongPerMonth: Math.round((calls * wrong) / made.length),
      },
    ];
  });
}

/** How many times more `a` costs than `b`, for "N times less" copy; null when not meaningful. */
export function timesMore(a: string, b: string): number | null {
  const big = toNano(a);
  const small = toNano(b);
  if (small === 0n || big <= small) return null;
  const times = Number((big * 10n) / small) / 10;
  return times >= 1.5 ? Math.round(times) : null;
}
