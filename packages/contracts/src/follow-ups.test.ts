import { describe, expect, it } from 'vitest';
import { FOLLOW_UPS_MARKER, splitFollowUps } from './follow-ups';

describe('splitFollowUps', () => {
  it('separates the answer from the suggested next questions', () => {
    const reply = `Use a small model for this.\n\n${FOLLOW_UPS_MARKER} Are there cheaper options? | How would it scale? | Show me example code`;
    expect(splitFollowUps(reply)).toEqual({
      text: 'Use a small model for this.',
      followUps: ['Are there cheaper options?', 'How would it scale?', 'Show me example code'],
    });
  });

  it('keeps a reply without suggestions as it is', () => {
    expect(splitFollowUps('Just an answer.')).toEqual({ text: 'Just an answer.', followUps: [] });
  });

  it('hides a marker that is still arriving while the reply streams', () => {
    expect(splitFollowUps('An answer.\n\n<<ne').text).toBe('An answer.');
    expect(splitFollowUps('An answer.\n<').text).toBe('An answer.');
    expect(splitFollowUps('a < b').text).toBe('a < b');
  });

  it('keeps at most three short, distinct questions and drops empty ones', () => {
    const long = 'x'.repeat(120);
    const reply = `Answer ${FOLLOW_UPS_MARKER} One? |  | One? | Two? | ${long} | Three? | Four?`;
    expect(splitFollowUps(reply).followUps).toEqual(['One?', 'Two?', 'Three?']);
  });
});
