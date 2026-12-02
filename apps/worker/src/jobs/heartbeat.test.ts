import { describe, expect, it } from 'vitest';
import { HEARTBEAT_QUEUE, handleHeartbeat } from './heartbeat';

describe('heartbeat job', () => {
  it('returns ISO time from injected clock', async () => {
    const result = await handleHeartbeat({ now: () => new Date('2026-12-02T03:04:05.000Z') });
    expect(result).toEqual({ receivedAt: '2026-12-02T03:04:05.000Z' });
  });

  it('uses a namespaced queue name', () => {
    expect(HEARTBEAT_QUEUE).toBe('system.heartbeat');
  });
});
