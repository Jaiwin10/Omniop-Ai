import { describe, expect, it } from 'vitest';
import { ApiErrorBody, CheckResult, LivenessResponse, ReadinessResponse } from './index';

describe('health contracts', () => {
  it('parses valid samples', () => {
    expect(CheckResult.parse({ status: 'pass', latencyMs: 3 })).toEqual({
      status: 'pass',
      latencyMs: 3,
    });
    expect(
      LivenessResponse.safeParse({
        status: 'ok',
        service: 'api',
        version: '0.0.0',
        time: '2026-12-02T01:00:00.000Z',
      }).success,
    ).toBe(true);
    expect(
      ReadinessResponse.safeParse({
        status: 'not_ready',
        checks: { database: { status: 'fail', latencyMs: 2000, detail: 'timed out' } },
      }).success,
    ).toBe(true);
  });

  it('rejects a non-ISO liveness time', () => {
    expect(
      LivenessResponse.safeParse({
        status: 'ok',
        service: 'api',
        version: '0.0.0',
        time: 'yesterday',
      }).success,
    ).toBe(false);
  });

  it('rejects unknown readiness status', () => {
    expect(ReadinessResponse.safeParse({ status: 'ok', checks: {} }).success).toBe(false);
  });
});

describe('error contract', () => {
  it('requires requestId', () => {
    expect(ApiErrorBody.safeParse({ error: { code: 'x', message: 'y' } }).success).toBe(false);
    expect(
      ApiErrorBody.safeParse({ error: { code: 'x', message: 'y', requestId: 'r1' } }).success,
    ).toBe(true);
  });
});
