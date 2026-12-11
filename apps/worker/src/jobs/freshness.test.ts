import { describe, expect, it } from 'vitest';
import { catalogIsStale } from './freshness';

const now = new Date('2026-12-11T12:00:00Z');

describe('catalogIsStale', () => {
  it('is stale with no successful run yet', () => {
    expect(catalogIsStale(null, now)).toBe(true);
  });

  it('is fresh within 20 hours of the last successful run, stale after', () => {
    expect(catalogIsStale(new Date('2026-12-10T17:00:00Z'), now)).toBe(false);
    expect(catalogIsStale(new Date('2026-12-10T15:59:00Z'), now)).toBe(true);
  });
});
