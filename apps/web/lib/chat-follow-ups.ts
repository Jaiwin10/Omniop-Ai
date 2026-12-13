import { splitFollowUps } from '@omniop/contracts';

/** Questions by what a reply talked about; used when a reply came without its own suggestions. */
const TOPICS: { match: RegExp; questions: string[] }[] = [
  {
    match: /\b(cost|price|usd|₹|rupee|budget|cheap|expensive|per token|a month)\b/i,
    questions: [
      'Are there cheaper options?',
      'What drives the cost the most?',
      'What would it cost in rupees?',
    ],
  },
  {
    match: /\b(users|scale|traffic|requests|load)\b/i,
    questions: ['How would this scale to 10,000 users?', 'Where would it break first at scale?'],
  },
  {
    match: /\b(code|backend|frontend|api|endpoint|node|python|javascript|typescript|sdk)\b/i,
    questions: ['Show me a minimal code example', 'What would the architecture look like?'],
  },
  {
    match: /\b(model|gemini|gpt|claude|llama|mistral|deepseek|context window)\b/i,
    questions: ['Compare the top two models for this', 'Which model fits best, and why?'],
  },
  {
    match: /\b(privacy|personal|sensitive|secure|security|data)\b/i,
    questions: ['How do I keep user data private?'],
  },
  {
    match: /\b(plan|project|build|app|product|mvp)\b/i,
    questions: ['Turn this into a project plan', 'What should I build first?'],
  },
];
const GENERAL = [
  'Explain that more simply',
  'What should I do first?',
  'Do I even need AI for this?',
  'What are the risks?',
  'Give me a step-by-step plan',
];

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The next-question buttons after a reply (ADR-061): Omniop's own suggestions for that reply,
 * or else questions that fit what it talked about. Never what the person already asked or was
 * just offered, so they change as the conversation moves on. At most three.
 */
export function nextQuestions(
  reply: string,
  alreadyAsked: readonly string[],
  justOffered: readonly string[] = [],
): string[] {
  const fresh = (q: string) => !alreadyAsked.some((asked) => same(asked, q));
  const own = splitFollowUps(reply).followUps.filter(fresh);
  if (own.length >= 2) return own.slice(0, 3);
  const picked = [...own];
  const fits = TOPICS.filter((topic) => topic.match.test(reply)).flatMap((t) => t.questions);
  const pool = [...fits, ...GENERAL, ...TOPICS.flatMap((t) => t.questions)];
  // First questions that were not on the buttons a moment ago, so the set visibly moves on.
  for (const avoidOffered of [true, false]) {
    for (const q of pool) {
      if (picked.length === 3) break;
      if (!fresh(q) || picked.some((p) => same(p, q))) continue;
      if (avoidOffered && justOffered.some((o) => same(o, q))) continue;
      picked.push(q);
    }
  }
  return picked;
}
