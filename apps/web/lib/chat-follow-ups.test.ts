import { FOLLOW_UPS_MARKER } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import { nextQuestions } from './chat-follow-ups';

describe('nextQuestions', () => {
  it("uses Omniop's own suggestions for this reply", () => {
    const reply = `Here is how.\n${FOLLOW_UPS_MARKER} What about privacy? | Which model is fastest? | Show code`;
    expect(nextQuestions(reply, [])).toEqual([
      'What about privacy?',
      'Which model is fastest?',
      'Show code',
    ]);
  });

  it('never suggests what the person already asked', () => {
    const reply = `Sure.\n${FOLLOW_UPS_MARKER} Are there cheaper options? | Show code | Explain simply`;
    expect(nextQuestions(reply, ['are there cheaper options?'])).toEqual([
      'Show code',
      'Explain simply',
    ]);
  });

  it('without suggestions, picks questions that fit what the reply talked about', () => {
    const costs = nextQuestions('It costs about USD 12 a month at this price per token.', []);
    expect(costs).toContain('Are there cheaper options?');
    const code = nextQuestions('Here is a backend in Node.js with an API endpoint.', []);
    expect(code).toContain('Show me a minimal code example');
    expect(costs).not.toEqual(code);
  });

  it('prefers questions that were not just on the buttons', () => {
    const reply = 'It costs about USD 12 a month at this price per token.';
    const first = nextQuestions(reply, []);
    const next = nextQuestions(reply, [], first);
    expect(next).toHaveLength(3);
    expect(next.some((q) => first.includes(q))).toBe(false);
  });

  it('always offers three, and changes them as the conversation moves on', () => {
    const first = nextQuestions('Hello! What would you like to build?', []);
    expect(first).toHaveLength(3);
    const later = nextQuestions('Hello! What would you like to build?', first);
    expect(later).toHaveLength(3);
    expect(later.some((q) => first.includes(q))).toBe(false);
  });
});
