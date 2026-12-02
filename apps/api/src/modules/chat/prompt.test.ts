import { describe, expect, it } from 'vitest';
import { historyFor, titleFrom } from './prompt';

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
});
