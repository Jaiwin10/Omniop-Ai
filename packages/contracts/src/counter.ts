import { z } from 'zod';

/**
 * ProofLab's counter: the person plays a customer, two or three AI models answer behind masks,
 * and the person corrects them with notes until they decide who gets the job (ADR-076).
 */
export const COUNTER = {
  seats: 3,
  turns: 20,
  notes: 12,
  tries: 5,
  textMax: 500,
  noteMax: 160,
  /** The questions needed before anyone can be hired. */
  minTurns: 2,
  /** Every answer may use this much, so models that think first still have room to reply. */
  maxOutputTokens: 2048,
  /** What a session may spend at first, and how much each "allow more" adds, up to the most. */
  limitUsd: '1.00',
  maxLimitUsd: '5.00',
} as const;

const Usd = z.string().regex(/^\d+\.\d{9}$/);

/** One attempt at one question. */
export const CounterTry = z.object({
  status: z.enum(['pending', 'done', 'failed']),
  /** The model's reply: untrusted data, shown as plain text only. */
  output: z.string().nullable(),
  /** Why there is no answer, as a kind the page explains (never a provider's own words). */
  problem: z.string().nullable(),
  /** The person said this answer was wrong. Answers nobody marks count as fine. */
  wrong: z.boolean(),
});
export type CounterTry = z.infer<typeof CounterTry>;

export const CounterTurn = z.object({
  text: z.string(),
  /** By seat: every attempt, oldest first. */
  answers: z.array(z.array(CounterTry).min(1)),
});
export type CounterTurn = z.infer<typeof CounterTurn>;

/** Who was behind each mask, and how they did. Only sent once the person has decided. */
export const CounterReveal = z.object({
  runId: z.uuid(),
  total: z.number().int().positive(),
  /** The seat that did best, or null when nobody got anything right. */
  winner: z.number().int().nullable(),
  /** The questions and notes are kept as the project's saved examples. */
  kept: z.boolean(),
  seats: z.array(
    z.object({
      providerId: z.string(),
      modelKey: z.string(),
      displayName: z.string(),
      /** Right before any correction, and at the end. */
      first: z.number().int(),
      final: z.number().int(),
      /** What one answer cost on average, from the last answer to each question; 0 without any. */
      perAnswerUsd: Usd,
    }),
  ),
});
export type CounterReveal = z.infer<typeof CounterReveal>;

export const CounterSession = z.object({
  id: z.uuid(),
  status: z.enum(['open', 'finished']),
  seats: z.number().int().min(2).max(COUNTER.seats),
  turns: z.array(CounterTurn),
  notes: z.array(z.string()),
  spentUsd: Usd,
  limitUsd: Usd,
  createdAt: z.iso.datetime(),
  reveal: CounterReveal.nullable(),
});
export type CounterSession = z.infer<typeof CounterSession>;

export const CounterState = z.object({
  session: CounterSession.nullable(),
  /** Providers this workspace has a key for. */
  keys: z.array(z.string()),
});

const Text = z.string().trim().min(1);
export const CounterStart = z.object({
  /** Models from the plan, which apply first. */
  prefer: z
    .array(z.object({ providerId: z.string().max(100), modelKey: z.string().max(300) }))
    .max(40)
    .default([]),
  /** Throw away the open session, if there is one, instead of carrying on with it. */
  restart: z.boolean().default(false),
});
export const CounterAsk = z.object({ text: Text.max(COUNTER.textMax) });
export const CounterTeach = z.object({
  turn: z.number().int().min(0).max(COUNTER.turns),
  seats: z
    .array(
      z
        .number()
        .int()
        .min(0)
        .max(COUNTER.seats - 1),
    )
    .min(1)
    .max(COUNTER.seats),
  /** What they should know. They try again with it; without one they are only marked wrong. */
  note: Text.max(COUNTER.noteMax).optional(),
});
export const CounterAnswerRef = z.object({
  turn: z.number().int().min(0).max(COUNTER.turns),
  seat: z
    .number()
    .int()
    .min(0)
    .max(COUNTER.seats - 1),
});
export const CounterNoteRef = z.object({ index: z.number().int().min(0).max(COUNTER.notes) });
