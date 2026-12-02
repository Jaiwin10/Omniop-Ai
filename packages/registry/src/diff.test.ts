import { describe, expect, it } from 'vitest';
import { diffObservations } from './diff';

describe('diffObservations', () => {
  const current = new Map([
    ['google/a|input_price', { id: 'obs-1', value: '0.3' }],
    ['google/a|output_price', { id: 'obs-2', value: '2.5' }],
  ]);

  it('inserts changed and new values and confirms unchanged ones', () => {
    const { inserts, confirms } = diffObservations(current, [
      { offeringKey: 'google/a', field: 'input_price', value: '0.3' },
      { offeringKey: 'google/a', field: 'output_price', value: '3' },
      { offeringKey: 'google/a', field: 'context_window', value: '1048576' },
    ]);
    expect(confirms).toEqual(['obs-1']);
    expect(inserts).toEqual([
      { offeringKey: 'google/a', field: 'output_price', value: '3' },
      { offeringKey: 'google/a', field: 'context_window', value: '1048576' },
    ]);
  });

  it('leaves values the source no longer mentions alone (they go stale, not away)', () => {
    const { inserts, confirms } = diffObservations(current, []);
    expect(inserts).toEqual([]);
    expect(confirms).toEqual([]);
  });
});
