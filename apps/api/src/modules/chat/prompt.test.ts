import { FOLLOW_UPS_MARKER } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import { historyFor, SYSTEM_PROMPT, titleFrom } from './prompt';

const m = (role: 'user' | 'assistant', content: string, status = 'complete' as const) => ({
  role,
  content,
  status,
});

describe('chat prompt', () => {
  it('titles from the first message, collapsed and cut to 60 characters', () => {
    expect(titleFrom('  Plan\n a   tutoring app ')).toBe('Plan a tutoring app');
    expect(titleFrom('x'.repeat(80))).toHaveLength(60);
    expect(titleFrom('   ')).toBe('New chat');
  });

  it('keeps the newest messages within the byte budget, always the newest one', () => {
    const history = historyFor(
      [m('user', 'a'.repeat(50)), m('assistant', 'b'.repeat(50)), m('user', 'c')],
      60,
    );
    expect(history).toEqual([{ role: 'user', text: 'c' }]);
    expect(historyFor([m('user', 'x'.repeat(100))], 10)).toHaveLength(1);
  });

  it('skips failed and refused replies and joins same-role turns', () => {
    const history = historyFor([
      m('user', 'one'),
      { role: 'assistant', content: 'broken', status: 'failed' as never },
      m('user', 'two'),
    ]);
    expect(history).toEqual([{ role: 'user', text: 'one\n\ntwo' }]);
  });

  it('starts with a person, never the assistant', () => {
    const history = historyFor([m('user', 'q'.repeat(30)), m('assistant', 'a'), m('user', 'b')], 5);
    expect(history[0]?.role).toBe('user');
  });

  it('no longer asks for suggested next questions, and never feeds old ones back to the model', () => {
    expect(SYSTEM_PROMPT).not.toContain(FOLLOW_UPS_MARKER);
    const history = historyFor([
      m('user', 'Which model?'),
      m('assistant', `Use a small one.\n\n${FOLLOW_UPS_MARKER} Cheaper? | Faster?`),
      m('user', 'Cheaper?'),
    ]);
    expect(history).toEqual([
      { role: 'user', text: 'Which model?' },
      { role: 'assistant', text: 'Use a small one.' },
      { role: 'user', text: 'Cheaper?' },
    ]);
  });
});
