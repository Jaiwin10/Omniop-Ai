import type { HandoffSnapshot, TwinGuards } from '@omniop/contracts';
import { header, table, usd } from './text';

/** What a developer has to build for each limit, in one line. */
const BUILD: { [G in keyof TwinGuards]-?: (value: number) => [string, string] } = {
  maxSteps: (n) => [
    `At most ${n} model calls to finish one use`,
    'Count the calls in the agent loop; at the limit, stop, tell the person and log it.',
  ],
  maxRedo: (n) => [
    n === 0
      ? 'Never ask again for an answer'
      : `Ask again at most ${n} ${n === 1 ? 'time' : 'times'}`,
    "Count attempts for each call. Set the SDK's own retry setting too, or the two multiply.",
  ],
  maxHistory: (n) => [
    n === 0 ? 'Send no earlier messages' : `Send at most the last ${n} earlier messages`,
    'Drop or summarise older messages in blocks, not one by one, so a cache stays useful.',
  ],
  cachePercent: (n) => [
    `Reuse repeated text from the provider's cache (planned: ${n}% of it)`,
    'Put fixed instructions first, with nothing that changes (no dates, no ids) before them. Check the cached-token count the provider returns.',
  ],
  maxAnswerTokens: (n) => [
    `Answers of at most ${n.toLocaleString('en')} tokens`,
    "Set the provider's maximum output tokens on every call, and handle an answer that was cut off.",
  ],
  dailyUses: (n) => [
    `At most ${n.toLocaleString('en')} uses a day for each person`,
    'Count uses per signed-in person on the server, never in the browser.',
  ],
  monthlyCapUsd: (n) => [
    `Stop at ${usd(String(n))} a month`,
    "Keep a running total on the server and stop calls at the limit; set the provider's own spend limit as a second lock.",
  ],
};

export const hasLimits = (s: HandoffSnapshot) =>
  Object.keys(s.stress?.inputs.guards ?? {}).length > 0;

/** COST_LIMITS.md: what the stress test showed and the limits to build in. */
export function limits(s: HandoffSnapshot): string {
  const { stress } = s;
  if (!stress) return '';
  const chosen = (Object.keys(BUILD) as (keyof TwinGuards)[]).flatMap((g) => {
    const value = stress.inputs.guards[g];
    return value === undefined ? [] : [BUILD[g](value)];
  });
  return [
    header(s, 'Cost limits'),
    '## What the stress test showed',
    `ChronoTwin played this plan through ${stress.months.toLocaleString('en')} possible months, with the limits below in place.`,
    '',
    table(
      ['Month', 'AI cost'],
      [
        ['As the plan assumes', usd(s.design.option.monthlyUsd)],
        ['A normal month (half cost less)', usd(stress.normalUsd)],
        ['A bad month (1 in 10 costs more)', usd(stress.badUsd)],
        ['A very bad month (1 in 100 costs more)', usd(stress.veryBadUsd)],
      ],
    ),
    '',
    'These follow from the assumptions below. They are not measurements: compare them with the first real month and correct them.',
    '',
    '## Limits to build in',
    chosen.length > 0
      ? table(['Limit', 'How'], chosen)
      : '**To decide:** no limits were chosen. Without a limit on steps, retries and spending, one fault can cost more than the whole plan.',
    '',
    '## Assumed behaviour',
    table(
      ['Behaviour', 'Usually', 'In a bad month'],
      (
        [
          ['Uses, compared with the plan', 'demandPercent', '%'],
          ['Messages in a conversation (chat parts)', 'messages', ''],
          ['Model calls to finish one use (chat and coding parts)', 'steps', ''],
          ['Answers asked for again', 'redoPercent', '%'],
          ['Length of text, compared with the plan', 'lengthPercent', '%'],
          ['Uses stuck in a loop, out of 10,000', 'stuckPer10k', ''],
          ['People who use it 20 times more than planned', 'heavyPercent', '%'],
        ] as const
      ).map(([label, key, unit]) => [
        label,
        `${stress.inputs[key].usual}${unit}`,
        `${stress.inputs[key].worst}${unit}`,
      ]),
    ),
    '',
  ].join('\n');
}
