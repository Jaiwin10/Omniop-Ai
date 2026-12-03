import { parseBrief } from '@omniop/intelligence';
import { describe, expect, it } from 'vitest';
import { fakeExtraction } from './fake-extraction';

describe('fakeExtraction (development and tests only)', () => {
  it('answers with a brief that passes the real validation', () => {
    const description =
      'A support assistant for 20,000 users that summarises tickets and takes payments.';
    const result = parseBrief(
      fakeExtraction(`<description>\n${description}\n</description>`),
      description,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.brief.capabilities.map((c) => c.id)).toEqual(
      expect.arrayContaining(['chat_assistant', 'summarization', 'payments']),
    );
    expect(result.brief.monthlyUsers).toEqual({
      value: 20000,
      origin: 'stated',
      quote: '20,000 users',
    });
  });

  it('still answers for a description with no recognisable parts', () => {
    expect(parseBrief(fakeExtraction('<description>\nhello\n</description>'), 'hello').ok).toBe(
      true,
    );
  });
});
