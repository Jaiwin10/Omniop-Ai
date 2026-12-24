import type { CounterReveal } from '@omniop/contracts';
import { toNano } from '@omniop/spend/money';
import { en } from '../../../lib/i18n/en';

/** Who is paid what, by the cost measured in this round: the only price ranking shown. */
export function priceRank(reveal: CounterReveal): ('cheapest' | 'middle' | 'priciest' | null)[] {
  const costs = reveal.seats.map((s) => toNano(s.perAnswerUsd));
  // Someone who never answered has no price, and must not look free.
  const sorted = costs.filter((c) => c > 0n).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return costs.map((c) =>
    c === 0n || sorted.length < 2
      ? null
      : c === sorted[0]
        ? 'cheapest'
        : c === sorted.at(-1)
          ? 'priciest'
          : 'middle',
  );
}

/** One plain sentence on what the round showed, from its own counts and measured costs only. */
export function lessonOf(reveal: CounterReveal): string {
  const t = en.prooflab.counter.reveal;
  const { winner } = reveal;
  if (winner === null) return t.nobodyWhy;
  const won = reveal.seats[winner];
  const rank = priceRank(reveal)[winner];
  const lesson =
    rank === 'cheapest'
      ? won && won.first < won.final
        ? t.cheapestTaught
        : t.cheapest
      : rank === 'middle'
        ? t.middle
        : rank === 'priciest'
          ? t.priciest
          : '';
  return `${lesson} ${t.direction(reveal.total)}`.trim();
}
