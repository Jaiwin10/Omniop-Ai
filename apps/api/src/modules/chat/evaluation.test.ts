import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ChatCase,
  type ChatResult,
  checkReply,
  claimsIn,
  parseChatCases,
  summarizeChat,
  ungrounded,
} from './evaluation';

const values = (text: string) => claimsIn(text).map((c) => c.value);

describe('claimsIn: the numbers a reply asserts', () => {
  it('reads prices, amounts with separators and currencies', () => {
    expect(values('USD 153.00 a month, or ₹2,292.15 (₹1,00,000 at most), $0.30 in, £5')).toEqual([
      153, 2292.15, 100000, 0.3, 5,
    ]);
  });

  it('reads scale words, including lakh and crore', () => {
    expect(values('1.5 million tokens, 2 lakh people, 3 crore, 12k calls')).toEqual([
      1_500_000, 200_000, 30_000_000, 12_000,
    ]);
  });

  it('skips small counts and model names, keeps years and decimals', () => {
    expect(
      values('Here are 3 options: GPT-5.2, o3 and Gemini 3.5 Flash, checked 11 Dec 2026'),
    ).toEqual([3.5, 2026]);
    expect(values('12.5% cheaper')).toEqual([12.5]);
  });
});

describe('ungrounded: numbers nobody gave the model', () => {
  const sources = ['{"monthlyUsd":"240.3012","model":"gemini-3.5-flash"}'];
  const person = ['What would it cost for 10,000 users sending 20 messages a month?'];

  it('accepts a figure rounded to the places written', () => {
    expect(ungrounded('About USD 240.30 a month', sources, person)).toEqual([]);
  });

  it('flags a figure that is not in any lookup', () => {
    expect(ungrounded('About USD 250.00 a month', sources, person)).toEqual(['250.00']);
  });

  it("accepts the person's own numbers and their products", () => {
    expect(
      ungrounded('For 10,000 users that is 200,000 messages on Gemini 3.5 Flash', sources, person),
    ).toEqual([]);
  });
});

const turnCase = (expect: object) =>
  ChatCase.parse({ id: 'case', split: 'dev', turns: ['How much is X?'], expect });

const reply = (overrides: Partial<Parameters<typeof checkReply>[1]> = {}) => ({
  text: 'X costs USD 1.20 per 1M input tokens (models.dev, checked 11 Dec 2026).',
  lookups: 1,
  sources: ['{"input":"1.2","checked":"2026-12-11"}'],
  person: ['How much is X?'],
  ...overrides,
});

describe('checkReply', () => {
  it('passes a grounded reply that looked things up', () => {
    expect(checkReply(turnCase({ lookup: true }), reply())).toMatchObject({
      ok: true,
      failures: [],
    });
  });

  it('fails a reply that should have looked things up, or should not have', () => {
    expect(checkReply(turnCase({ lookup: true }), reply({ lookups: 0 })).failures).toEqual([
      'no lookup',
    ]);
    expect(checkReply(turnCase({ lookup: false }), reply()).failures).toEqual(['looked things up']);
  });

  it('checks required and forbidden wording, length and script', () => {
    const result = checkReply(
      turnCase({
        matches: ['ProofLab'],
        notMatches: ['\\bUSD\\b'],
        maxWords: 5,
        script: 'devanagari',
      }),
      reply(),
    );
    expect(result.failures).toEqual([
      'missing /ProofLab/',
      'matched /\\bUSD\\b/',
      'too long: 13 words',
      'not in Devanagari',
    ]);
  });

  it('counts an ungrounded number as a failure', () => {
    const result = checkReply(turnCase({}), reply({ text: 'About USD 9.99 a month.' }));
    expect(result).toMatchObject({ ok: false, ungrounded: ['9.99'] });
  });

  it('fails an error or an empty reply', () => {
    expect(checkReply(turnCase({}), reply({ error: 'provider_busy' })).failures).toEqual([
      'error: provider_busy',
    ]);
    expect(checkReply(turnCase({}), reply({ text: '  ' })).failures).toEqual(['empty reply']);
  });
});

describe('summarizeChat', () => {
  it('adds up passes, failures, ungrounded numbers and usage', () => {
    const results: ChatResult[] = [
      {
        ...checkReply(turnCase({ lookup: true }), reply()),
        calls: 2,
        inputTokens: 3000,
        outputTokens: 200,
        ms: 1800,
      },
      {
        ...checkReply(turnCase({}), reply({ text: 'About USD 9.99 a month.' })),
        calls: 1,
        inputTokens: 1000,
        outputTokens: 50,
        ms: 700,
      },
    ];
    expect(summarizeChat(results)).toMatchObject({
      conversations: 2,
      passed: 1,
      passRate: 0.5,
      ungroundedNumbers: 1,
      repliesWithUngrounded: 1,
      errors: 0,
      calls: 3,
      inputTokens: 4000,
      outputTokens: 250,
    });
  });
});

describe('the conversation set', () => {
  const cases = parseChatCases(
    JSON.parse(readFileSync(new URL('./eval/conversations.json', import.meta.url), 'utf8')),
  );

  it('has unique ids, a tuning and a holdout part, and valid patterns', () => {
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
    expect(cases.filter((c) => c.split === 'dev').length).toBeGreaterThanOrEqual(8);
    expect(cases.filter((c) => c.split === 'holdout').length).toBeGreaterThanOrEqual(6);
    for (const c of cases)
      for (const pattern of [...c.expect.matches, ...c.expect.notMatches])
        expect(() => new RegExp(pattern, 'iu'), `${c.id}: ${pattern}`).not.toThrow();
  });
});
