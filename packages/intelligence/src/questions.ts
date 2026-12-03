import {
  type Answer,
  CURRENCIES,
  type ProjectBrief,
  type Question,
  type QuestionId,
} from '@omniop/contracts';
import { z } from 'zod';

type Ask = Question & { has: (brief: ProjectBrief) => boolean; assumed: unknown };

/** Ordered by how much the answer changes the architecture and its cost. */
const ASKS: Ask[] = [
  {
    id: 'monthlyUsers',
    prompt: 'About how many people will use it each month?',
    kind: 'number',
    defaultLabel: 'If you skip, Omniop assumes 1,000 people a month.',
    assumed: 1000,
    has: (b) => b.monthlyUsers !== undefined && b.monthlyUsers.origin !== 'assumed',
  },
  {
    id: 'budget',
    prompt: 'What monthly budget do you have for running it?',
    kind: 'money',
    defaultLabel: 'If you skip, Omniop compares options without a budget limit.',
    assumed: null,
    has: (b) => b.budget !== undefined && b.budget.origin !== 'assumed',
  },
  {
    id: 'sensitiveData',
    prompt: 'Will it handle personal, financial, health or other sensitive data?',
    kind: 'yes_no',
    defaultLabel: 'If you skip, Omniop assumes yes and favours privacy-safe options.',
    assumed: true,
    has: (b) => b.sensitiveData !== undefined && b.sensitiveData.origin !== 'assumed',
  },
  {
    id: 'languages',
    prompt: 'Which languages must it work in?',
    kind: 'languages',
    defaultLabel: 'If you skip, Omniop assumes English only.',
    assumed: ['English'],
    has: (b) => b.languages !== undefined && b.languages.origin !== 'assumed',
  },
  {
    id: 'latency',
    prompt: 'Do answers need to appear while people wait, or can they arrive later?',
    kind: 'choice',
    options: [
      { value: 'interactive', label: 'While people wait (a few seconds)' },
      { value: 'batch', label: 'Later is fine (minutes or hours)' },
    ],
    defaultLabel: 'If you skip, Omniop assumes people are waiting.',
    assumed: 'interactive',
    has: (b) => b.latency !== undefined && b.latency.origin !== 'assumed',
  },
];

/** At most five questions, only for facts not already stated, answered or edited. */
export function questionsFor(brief: ProjectBrief): Question[] {
  const skipped = new Set(brief.skippedQuestions ?? []);
  return ASKS.filter((ask) => !ask.has(brief) && !skipped.has(ask.id))
    .slice(0, 5)
    .map(({ has: _has, assumed: _assumed, ...question }) => question);
}

const VALUES: Record<QuestionId, z.ZodType> = {
  monthlyUsers: z.number().int().min(1).max(1_000_000_000),
  budget: z.object({ amount: z.number().min(0).max(1_000_000_000), currency: z.enum(CURRENCIES) }),
  sensitiveData: z.boolean(),
  languages: z.array(z.string().trim().min(1).max(40)).min(1).max(20),
  latency: z.enum(['interactive', 'batch']),
};

/**
 * Records answers as `answered` and skips as the stated default, marked `assumed`. A fact the
 * person stated or edited is never replaced by a skipped default. Throws on a mistyped answer.
 */
export function applyAnswers(brief: ProjectBrief, answers: readonly Answer[]): ProjectBrief {
  const next: ProjectBrief = { ...brief };
  for (const answer of answers) {
    const ask = ASKS.find((a) => a.id === answer.id);
    if (!ask) continue;
    if (answer.skip) {
      if (ask.has(brief)) continue;
      next.skippedQuestions = [...new Set([...(next.skippedQuestions ?? []), answer.id])];
      if (ask.assumed !== null) {
        (next as Record<string, unknown>)[answer.id] = { value: ask.assumed, origin: 'assumed' };
      }
      continue;
    }
    const value = VALUES[answer.id].parse(answer.value);
    (next as Record<string, unknown>)[answer.id] = { value, origin: 'answered' };
  }
  return next;
}
