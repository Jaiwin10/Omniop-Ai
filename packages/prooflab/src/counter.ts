import type { CounterTry, ProjectBrief } from '@omniop/contracts';
import { fromNano } from '@omniop/spend/money';

type Priced = {
  providerId: string;
  modelKey: string;
  inputPerM: string;
  outputPerM: string;
  releaseDate?: string;
};
const NOBODY = { inputPerM: '1', outputPerM: '1' };
const id = (m: { providerId: string; modelKey: string }) => `${m.providerId}/${m.modelKey}`;
/** Above this the longest answer alone would cost over 9 cents: too dear to chat with. */
const MAX_OUTPUT_PER_M = 45;
/** How many of each maker's newest models the price levels are chosen from. */
const RECENT = 8;
/** Made for one trade or for writing code: a poor stand-in for a general assistant. */
const SPECIALISED = /(health|medic|legal|law|financ|codex|coder|code)/i;
/** A reply is about as long as its question here, so the two prices count alike. */
const price = (m: Pick<Priced, 'inputPerM' | 'outputPerM'>) =>
  Number(m.inputPerM) + Number(m.outputPerM);

/**
 * Who applies for the job. The plan's own models come first; free seats go to recent models at
 * other price levels (the cheapest, the dearest, then the one nearest halfway between them),
 * because the question the counter answers is whether paying more is worth it. Makers not seated
 * yet go first, so the round compares more than one. A stated rule, not a recommendation.
 */
export function pickApplicants<T extends Priced>(
  models: T[],
  prefer: { providerId: string; modelKey: string }[],
  seats: number,
): T[] {
  const usable = models.filter((m) => Number(m.outputPerM) <= MAX_OUTPUT_PER_M);
  const byId = new Map(usable.map((m) => [id(m), m]));
  const chosen = new Map<string, T>();
  for (const wanted of prefer) {
    const found = byId.get(id(wanted));
    if (found && chosen.size < seats) chosen.set(id(found), found);
  }
  const newest = usable
    .filter((m) => !chosen.has(id(m)) && !SPECIALISED.test(m.modelKey))
    .sort(
      (a, b) =>
        (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '') || id(a).localeCompare(id(b)),
    );
  // The newest of every maker, so one with many releases does not crowd out the others.
  const recent = newest
    .filter((m) => newest.filter((o) => o.providerId === m.providerId).indexOf(m) < RECENT)
    .sort((a, b) => price(a) - price(b) || id(a).localeCompare(id(b)));
  const halfway = Math.sqrt(price(recent[0] ?? NOBODY) * price(recent.at(-1) ?? NOBODY));
  // How far a price is from halfway, in times rather than dollars.
  const distance = (m: T) => Math.abs(Math.log(price(m) / halfway));
  const wants: ((from: T[]) => T | undefined)[] = [
    (from) => from[0],
    (from) => from.at(-1),
    (from) => [...from].sort((a, b) => distance(a) - distance(b))[0],
  ];
  for (const want of wants) {
    if (chosen.size >= seats) break;
    const left = recent.filter((m) => !chosen.has(id(m)));
    const seated = new Set([...chosen.values()].map((m) => m.providerId));
    const fresh = left.filter((m) => !seated.has(m.providerId));
    const next = want(fresh.length > 0 ? fresh : left);
    if (next) chosen.set(id(next), next);
  }
  return [...chosen.values()];
}

/** What the models are told when the project has no instructions of its own yet. */
export function jobFromBrief(brief: ProjectBrief): string {
  const facts = brief.constraints.map((c) => `- ${c.value}`);
  return [
    'You are the assistant in this product, talking to one of its customers.',
    `<product>\n${brief.summary}\n</product>`,
    ...(facts.length > 0 ? [`What the owner asked for:\n${facts.join('\n')}`] : []),
  ].join('\n');
}

const NOTES = "The owner's notes. Follow every one:";

/** The job plus the notes taught so far. Also what is kept as the project's instructions. */
export function withNotes(job: string, notes: string[]): string {
  const base = job.split(`\n\n${NOTES}`)[0] ?? job;
  return notes.length === 0
    ? base
    : `${base}\n\n${NOTES}\n${notes.map((n) => `- ${n}`).join('\n')}`;
}

/** The notes already in a project's instructions, so keeping new ones never drops them. */
export function notesIn(instructions: string): string[] {
  const block = instructions.split(`\n\n${NOTES}\n`)[1];
  return block
    ? block
        .split('\n')
        .filter((l) => l.startsWith('- '))
        .map((l) => l.slice(2))
    : [];
}

export const counterSystem = (job: string, notes: string[]) =>
  `${withNotes(job, notes)}\n\nWrite only your reply to the customer, as plain text.`;

type Scored = { status: CounterTry['status']; wrong: boolean; costNano: bigint };

/** How each seat did. An answer nobody marked wrong counts as right; no answer never does. */
export function scoreCounter(turns: Scored[][][], seats: number) {
  const scores = Array.from({ length: seats }, (_, seat) => {
    let first = 0;
    let final = 0;
    let cost = 0n;
    let answered = 0n;
    for (const answers of turns) {
      const tries = answers[seat] ?? [];
      const opening = tries.find((t) => t.status === 'done');
      const last = tries.at(-1);
      if (opening && !opening.wrong) first += 1;
      if (last?.status === 'done' && !last.wrong) final += 1;
      if (last?.status === 'done') {
        cost += last.costNano;
        answered += 1n;
      }
    }
    return { first, final, perAnswerNano: answered ? (cost + answered - 1n) / answered : 0n };
  });
  // Most right at the end; among equals the cheapest, then the one that needed less teaching.
  const [best] = scores
    .map((s, seat) => ({ ...s, seat }))
    .filter((s) => s.final > 0)
    .sort(
      (a, b) => b.final - a.final || Number(a.perAnswerNano - b.perAnswerNano) || b.first - a.first,
    );
  return {
    winner: best?.seat ?? null,
    seats: scores.map((s) => ({
      first: s.first,
      final: s.final,
      perAnswerUsd: fromNano(s.perAnswerNano),
    })),
  };
}
