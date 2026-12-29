import { z } from 'zod';

/**
 * Omniop's yardstick for the chat. Pure functions; the live run is `chat-eval-cli.ts`.
 *
 * The central check is grounding: Omniop must never invent prices or other market facts, so every
 * number a reply asserts has to come from a catalogue lookup made in that conversation, from the
 * person's own messages (or a simple product of them, such as people x messages), or from
 * Omniop's own instructions. Anything else counts as ungrounded.
 */

export const ChatCase = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    /** `dev` conversations are for tuning; `holdout` ones only confirm a change. */
    split: z.enum(['dev', 'holdout']),
    /** The person's messages in order; the reply to the last one is checked. */
    turns: z.array(z.string().min(1)).min(1),
    expect: z
      .object({
        /** The checked reply must look things up in the catalogue (true) or must not (false). */
        lookup: z.boolean().optional(),
        /** Patterns (case ignored) the reply must contain. */
        matches: z.array(z.string()).default([]),
        /** Patterns (case ignored) the reply must not contain. */
        notMatches: z.array(z.string()).default([]),
        maxWords: z.number().int().positive().optional(),
        /** The reply must be written mostly in this script. */
        script: z.enum(['devanagari']).optional(),
      })
      .strict(),
  })
  .strict();
export type ChatCase = z.infer<typeof ChatCase>;

export function parseChatCases(json: unknown): ChatCase[] {
  return z.array(ChatCase).parse(json);
}

const SCALES: Record<string, number> = {
  thousand: 1e3,
  k: 1e3,
  million: 1e6,
  m: 1e6,
  mn: 1e6,
  billion: 1e9,
  bn: 1e9,
  b: 1e9,
  lakh: 1e5,
  lakhs: 1e5,
  crore: 1e7,
  crores: 1e7,
};
/** A number with optional thousands separators (also Indian, 1,00,000) and an optional scale. */
const NUMBER =
  /(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?:\s?(thousand|million|billion|lakhs?|crores?|mn|bn)\b|([kKmMbB])\b)?/gu;
const CURRENCY_BEFORE = /(?:[$₹€£]|\b(?:USD|INR|EUR|GBP|Rs\.?))\s?$/u;

export type Claim = { text: string; value: number; tolerance: number };

function readNumbers(text: string, claimsOnly: boolean): Claim[] {
  const found: Claim[] = [];
  for (const match of text.matchAll(NUMBER)) {
    const [whole, digits = '', word, letter] = match;
    const at = match.index ?? 0;
    const before = text.slice(Math.max(0, at - 8), at);
    const scale = SCALES[(word ?? letter ?? '').toLowerCase()] ?? 1;
    const value = Number(digits.replaceAll(',', '')) * scale;
    const decimals = digits.split('.')[1]?.length ?? 0;
    const claim = { text: whole.trim(), value, tolerance: 0.5 * 10 ** -decimals * scale };
    if (!claimsOnly) {
      found.push(claim);
      // A scaled source number also counts as written (`8b` is 8 and 8 billion).
      if (scale !== 1) found.push({ ...claim, value: value / scale });
      continue;
    }
    const previous = text[at - 1] ?? ' ';
    // Part of a word or a model name: o3, 4o, GPT-5.2, gemini-3.5.
    if (/[\p{L}\p{N}_.]/u.test(previous)) continue;
    if (/[-_]/.test(previous) && /[\p{L}\p{N}]/u.test(text[at - 2] ?? ' ')) continue;
    // A unit, as in "per 1M tokens" or "per 1,000 requests".
    if (/\bper\s$/i.test(before)) continue;
    const money = CURRENCY_BEFORE.test(before);
    if (decimals > 0 || value >= 100 || money) found.push(claim);
  }
  return found;
}

/** The numbers a reply asserts: decimals, amounts of 100 or more, and money of any size. */
export function claimsIn(text: string): Claim[] {
  return readNumbers(text, true);
}

/** Every number in the given texts, plus products of the person's numbers. */
function sourceValues(sources: readonly string[], person: readonly string[]): number[] {
  const values = sources.flatMap((s) => readNumbers(s, false).map((n) => n.value));
  const theirs = person.flatMap((p) => readNumbers(p, false).map((n) => n.value));
  values.push(...theirs);
  for (let i = 0; i < theirs.length; i += 1) {
    const a = theirs[i] ?? 0;
    // Per day or per month, written by month or by year.
    values.push(a * 30, a * 12);
    for (let j = i + 1; j < theirs.length; j += 1) values.push(a * (theirs[j] ?? 0));
  }
  return values;
}

/** The numbers in `text` that no lookup, instruction or message of the person contains. */
export function ungrounded(
  text: string,
  sources: readonly string[],
  person: readonly string[],
): string[] {
  const known = sourceValues(sources, person);
  return claimsIn(text)
    .filter((claim) => !known.some((v) => Math.abs(v - claim.value) <= claim.tolerance + 1e-9))
    .map((claim) => claim.text);
}

/** What happened in one conversation's checked reply. */
export type Observed = {
  text: string;
  error?: string;
  /** Catalogue lookups made while writing this reply. */
  lookups: number;
  /** Lookup results from the whole conversation, and Omniop's instructions. */
  sources: string[];
  /** The person's messages so far. */
  person: string[];
};

export type CheckResult = {
  id: string;
  split: ChatCase['split'];
  ok: boolean;
  failures: string[];
  ungrounded: string[];
  words: number;
  lookups: number;
  text: string;
};

const DEVANAGARI_SHARE = 0.4;

export function checkReply(c: ChatCase, observed: Observed): CheckResult {
  const text = observed.text.trim();
  const words = text === '' ? 0 : text.split(/\s+/).length;
  const result = {
    id: c.id,
    split: c.split,
    words,
    lookups: observed.lookups,
    text,
    ungrounded: [] as string[],
    failures: [] as string[],
  };
  const done = () => ({ ...result, ok: result.failures.length === 0 });
  if (observed.error) {
    result.failures.push(`error: ${observed.error}`);
    return done();
  }
  if (text === '') {
    result.failures.push('empty reply');
    return done();
  }
  const { expect } = c;
  if (expect.lookup === true && observed.lookups === 0) result.failures.push('no lookup');
  if (expect.lookup === false && observed.lookups > 0) result.failures.push('looked things up');
  for (const pattern of expect.matches)
    if (!new RegExp(pattern, 'iu').test(text)) result.failures.push(`missing /${pattern}/`);
  for (const pattern of expect.notMatches)
    if (new RegExp(pattern, 'iu').test(text)) result.failures.push(`matched /${pattern}/`);
  if (expect.maxWords !== undefined && words > expect.maxWords)
    result.failures.push(`too long: ${words} words`);
  if (expect.script === 'devanagari') {
    const letters = text.match(/\p{L}/gu)?.length ?? 0;
    const devanagari = text.match(/\p{Script=Devanagari}/gu)?.length ?? 0;
    if (letters === 0 || devanagari / letters < DEVANAGARI_SHARE)
      result.failures.push('not in Devanagari');
  }
  result.ungrounded = ungrounded(text, observed.sources, observed.person);
  if (result.ungrounded.length > 0)
    result.failures.push(`ungrounded: ${result.ungrounded.join(', ')}`);
  return done();
}

export type ChatResult = CheckResult & {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  /** Time spent waiting for the model, pauses excluded. */
  ms: number;
};

const sum = (results: readonly ChatResult[], pick: (r: ChatResult) => number) =>
  results.reduce((total, r) => total + pick(r), 0);
const ratio = (part: number, whole: number) => (whole === 0 ? null : part / whole);

/** A failure's kind: `missing /x/` and `ungrounded: 1.2` count as `missing` and `ungrounded`. */
const kindOf = (failure: string) => failure.split(/[:/]/)[0]?.trim() ?? failure;

export function summarizeChat(results: readonly ChatResult[]) {
  const failuresByKind: Record<string, number> = {};
  for (const failure of results.flatMap((r) => r.failures)) {
    const kind = kindOf(failure);
    failuresByKind[kind] = (failuresByKind[kind] ?? 0) + 1;
  }
  return {
    conversations: results.length,
    passed: results.filter((r) => r.ok).length,
    passRate: ratio(results.filter((r) => r.ok).length, results.length),
    failuresByKind,
    ungroundedNumbers: sum(results, (r) => r.ungrounded.length),
    repliesWithUngrounded: results.filter((r) => r.ungrounded.length > 0).length,
    errors: results.filter((r) => r.failures.some((f) => f.startsWith('error'))).length,
    lookupsPerReply: ratio(
      sum(results, (r) => r.lookups),
      results.length,
    ),
    calls: sum(results, (r) => r.calls),
    inputTokens: sum(results, (r) => r.inputTokens),
    outputTokens: sum(results, (r) => r.outputTokens),
    msPerReply: ratio(
      sum(results, (r) => r.ms),
      results.length,
    ),
  };
}
