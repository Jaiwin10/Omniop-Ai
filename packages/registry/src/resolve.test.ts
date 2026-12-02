import { describe, expect, it } from 'vitest';
import { resolveValue } from './resolve';

const now = new Date('2026-12-10T12:00:00Z');
const day = (n: number) => new Date(now.getTime() - n * 86_400_000);
const obs = (sourceId: string, value: string, changedDaysAgo: number, confirmedDaysAgo = 0) => ({
  sourceId,
  value,
  firstSeenAt: day(changedDaysAgo),
  lastConfirmedAt: day(confirmedDaysAgo),
  verified: false,
});
const verified = (value: string, daysAgo: number) => ({
  ...obs('admin', value, daysAgo, daysAgo),
  verified: true,
});

describe('resolveValue', () => {
  it('reports one source as single-source and two agreeing sources as agreed', () => {
    expect(resolveValue('input_price', [obs('a', '0.3', 5)], now)).toMatchObject({
      value: '0.3',
      status: 'single-source',
      stale: false,
    });
    expect(
      resolveValue('input_price', [obs('a', '0.3', 5), obs('b', '0.3', 2)], now),
    ).toMatchObject({ value: '0.3', status: 'agreed' });
  });

  it('shows a disagreement as disputed, with no single value', () => {
    expect(
      resolveValue('input_price', [obs('a', '0.75', 5), obs('b', '1.25', 5)], now),
    ).toMatchObject({ value: null, status: 'disputed' });
  });

  it('lets a verified value settle a dispute until a source changes again', () => {
    const settled = [obs('a', '0.75', 5), obs('b', '1.25', 5), verified('1.25', 1)];
    expect(resolveValue('input_price', settled, now)).toMatchObject({
      value: '1.25',
      status: 'verified',
    });
    const changedSince = [obs('a', '0.9', 0), obs('b', '1.25', 5), verified('1.25', 1)];
    expect(resolveValue('input_price', changedSince, now)).toMatchObject({ status: 'disputed' });
  });

  it('marks a value stale when nothing has confirmed it for more than 7 days', () => {
    expect(resolveValue('input_price', [obs('a', '0.3', 20, 8)], now).stale).toBe(true);
  });

  it('knows nothing when no source says anything', () => {
    expect(resolveValue('input_price', [], now)).toMatchObject({ value: null, status: 'unknown' });
  });
});
