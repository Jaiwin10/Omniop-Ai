import { createFakeProvider } from '@omniop/providers';
import { describe, expect, it } from 'vitest';
import type { SpendGuard } from './guard';
import { guardedGenerate } from './guarded';

const guard = () => {
  const log: string[] = [];
  const stub = {
    reserve: async () => {
      log.push('reserve');
      return { ok: true, id: 'r1' };
    },
    settle: async () => {
      log.push('settle');
      return { actualUsd: '0.000001' };
    },
    fail: async () => {
      log.push('fail');
    },
  } as unknown as SpendGuard;
  return { stub, log };
};
const request = {
  model: 'm',
  system: 's',
  turns: [{ role: 'user' as const, text: 'hi' }],
  maxOutputTokens: 10,
};
const run = (provider: Parameters<typeof guardedGenerate>[0]['provider'], g: SpendGuard) =>
  guardedGenerate({
    guard: g,
    provider,
    model: { provider: 'google', model: 'm' },
    userId: null,
    workspaceId: null,
    workflow: 'evaluation',
  })(request);

describe('guardedGenerate (KI-100)', () => {
  it('tries a busy call again and records one call', async () => {
    let calls = 0;
    const provider = createFakeProvider({
      delayMs: 0,
      script: () =>
        ++calls < 3 ? { deltas: ['x'], failAfter: 0, failKind: 'unavailable' } : { deltas: ['ok'] },
    });
    const { stub, log } = guard();
    expect((await run(provider, stub)).text).toBe('ok');
    expect(calls).toBe(3);
    expect(log).toEqual(['reserve', 'settle']);
  });

  it('gives up after three retries, and at once on an error that is not busy', async () => {
    let calls = 0;
    const busy = createFakeProvider({
      delayMs: 0,
      script: () => (++calls, { deltas: ['x'], failAfter: 0, failKind: 'rate_limited' }),
    });
    const a = guard();
    await expect(run(busy, a.stub)).rejects.toMatchObject({ kind: 'rate_limited' });
    expect(calls).toBe(4);
    expect(a.log).toEqual(['reserve', 'fail']);

    calls = 0;
    const broken = createFakeProvider({
      delayMs: 0,
      script: () => (++calls, { deltas: ['x'], failAfter: 0, failKind: 'invalid_request' }),
    });
    await expect(run(broken, guard().stub)).rejects.toMatchObject({ kind: 'invalid_request' });
    expect(calls).toBe(1);
  });
});
