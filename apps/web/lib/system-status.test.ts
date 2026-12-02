import { describe, expect, it } from 'vitest';
import { getSystemStatus } from './system-status';

const API = 'http://api.test';

function respond(status: number, body: unknown): typeof fetch {
  return async () => new Response(JSON.stringify(body), { status });
}

describe('getSystemStatus', () => {
  it('ready on 200', async () => {
    const status = await getSystemStatus(
      respond(200, { status: 'ready', checks: { database: { status: 'pass', latencyMs: 2 } } }),
      API,
    );
    expect(status.api).toBe('ready');
    expect(status.checks.database?.status).toBe('pass');
  });

  it('degraded on 503 with checks', async () => {
    const checks = { database: { status: 'fail', latencyMs: 2000, detail: 'timed out' } };
    const status = await getSystemStatus(respond(503, { status: 'not_ready', checks }), API);
    expect(status).toEqual({ api: 'degraded', checks });
  });

  it('reports unreachable when fetch rejects', async () => {
    const failing: typeof fetch = async () => {
      throw new TypeError('fetch failed');
    };
    expect(await getSystemStatus(failing, API)).toEqual({ api: 'unreachable', checks: {} });
  });

  it('reports unreachable on invalid body', async () => {
    expect(await getSystemStatus(respond(200, { hello: 'world' }), API)).toEqual({
      api: 'unreachable',
      checks: {},
    });
  });

  it('queries the readiness endpoint', async () => {
    let requested = '';
    const spy: typeof fetch = async (input) => {
      requested = String(input);
      return new Response(JSON.stringify({ status: 'ready', checks: {} }), { status: 200 });
    };
    await getSystemStatus(spy, API);
    expect(requested).toBe('http://api.test/v1/health/ready');
  });
});
