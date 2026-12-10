import { loadServerEnv, type ServerEnv } from '@omniop/config';
import { ApiErrorBody, type CheckResult, LivenessResponse } from '@omniop/contracts';
import { createDatabase } from '@omniop/db';
import { createDevMailbox } from '@omniop/mail';
import { describe, expect, it } from 'vitest';
import { type AppDeps, buildApp } from './app';

const pass = async (): Promise<CheckResult> => ({ status: 'pass', latencyMs: 1 });

function testEnv(overrides: Partial<ServerEnv> = {}): ServerEnv {
  return {
    ...loadServerEnv({ DATABASE_URL: 'postgres://u:p@localhost:5432/db', NODE_ENV: 'test' }),
    nodeEnv: 'test',
    ...overrides,
  };
}

// The pool connects lazily and health routes never query it; port 1 makes any accidental use fail.
const unusedDatabase = createDatabase('postgres://u:p@127.0.0.1:1/unused');

function build(overrides: Partial<AppDeps> = {}, env: Partial<ServerEnv> = {}) {
  return buildApp({
    env: testEnv(env),
    version: '0.0.0-test',
    readinessChecks: { database: pass },
    db: unusedDatabase.db,
    mailer: createDevMailbox(),
    ...overrides,
  });
}

describe('api', () => {
  it('liveness', async () => {
    const app = await build();
    const response = await app.inject({ method: 'GET', url: '/v1/health' });
    expect(response.statusCode).toBe(200);
    const body = LivenessResponse.parse(response.json());
    expect(body.service).toBe('api');
    await app.close();
  });

  it('request ids', async () => {
    const app = await build();
    const generated = await app.inject({ method: 'GET', url: '/v1/health' });
    expect(generated.headers['x-request-id']).toMatch(/^[A-Za-z0-9_-]{8,128}$/);

    const echoed = await app.inject({
      method: 'GET',
      url: '/v1/health',
      headers: { 'x-request-id': 'abc12345-req' },
    });
    expect(echoed.headers['x-request-id']).toBe('abc12345-req');

    const replaced = await app.inject({
      method: 'GET',
      url: '/v1/health',
      headers: { 'x-request-id': '<script>' },
    });
    expect(replaced.headers['x-request-id']).not.toBe('<script>');
    expect(replaced.headers['x-request-id']).toMatch(/^[A-Za-z0-9_-]{8,128}$/);
    await app.close();
  });

  it('readiness passes', async () => {
    const app = await build();
    const response = await app.inject({ method: 'GET', url: '/v1/health/ready' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'ready' });
    await app.close();
  });

  it('readiness hides internal error messages', async () => {
    const app = await build({
      readinessChecks: {
        database: async () => {
          throw new Error('password authentication failed for user x');
        },
      },
    });
    const response = await app.inject({ method: 'GET', url: '/v1/health/ready' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      status: 'not_ready',
      checks: { database: { status: 'fail' } },
    });
    expect(response.body).not.toContain('password authentication');
    await app.close();
  });

  it('readiness fails fast when a check hangs', async () => {
    const app = await build(
      { readinessChecks: { database: () => new Promise<CheckResult>(() => {}) } },
      { readinessTimeoutMs: 50 },
    );
    const started = Date.now();
    const response = await app.inject({ method: 'GET', url: '/v1/health/ready' });
    expect(Date.now() - started).toBeLessThan(500);
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      checks: { database: { status: 'fail', detail: 'timed out' } },
    });
    await app.close();
  });

  it('not found uses error contract', async () => {
    const app = await build();
    const response = await app.inject({ method: 'GET', url: '/nope' });
    expect(response.statusCode).toBe(404);
    const body = ApiErrorBody.parse(response.json());
    expect(body.error.requestId).toBe(response.headers['x-request-id']);
    await app.close();
  });

  it('hides error details in production', async () => {
    const app = await build({}, { nodeEnv: 'production' });
    app.get('/boom', async () => {
      throw new Error('db exploded');
    });
    const response = await app.inject({ method: 'GET', url: '/boom' });
    expect(response.statusCode).toBe(500);
    const body = ApiErrorBody.parse(response.json());
    expect(body.error).toMatchObject({ code: 'internal_error', message: 'Internal server error' });
    expect(response.body).not.toContain('db exploded');
    expect(response.body).not.toContain('stack');
    await app.close();
  });

  it('security headers', async () => {
    const app = await build();
    const response = await app.inject({ method: 'GET', url: '/v1/health' });
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
    await app.close();
  });

  it('rate limits', async () => {
    const app = await build({}, { rateLimitMax: 2 });
    for (let i = 0; i < 2; i++) {
      expect((await app.inject({ method: 'GET', url: '/v1/openapi.json' })).statusCode).toBe(200);
    }
    const limited = await app.inject({ method: 'GET', url: '/v1/openapi.json' });
    expect(limited.statusCode).toBe(429);
    expect(ApiErrorBody.parse(limited.json()).error.code).toBe('rate_limited');
    await app.close();
  });

  it('does not rate limit health probes', async () => {
    const app = await build({}, { rateLimitMax: 1 });
    for (let i = 0; i < 3; i++) {
      expect((await app.inject({ method: 'GET', url: '/v1/health' })).statusCode).toBe(200);
    }
    await app.close();
  });

  it('in production, readiness says only pass or fail per check (KI-14)', async () => {
    const app = await build(
      {
        readinessChecks: {
          database: async () => ({ status: 'pass', latencyMs: 3 }),
          vectorExtension: async () => ({ status: 'pass', latencyMs: 4, detail: '0.8.0' }),
        },
      },
      { nodeEnv: 'production' },
    );
    const response = await app.inject({ method: 'GET', url: '/v1/health/ready' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ready',
      checks: { database: { status: 'pass' }, vectorExtension: { status: 'pass' } },
    });
    await app.close();
  });

  it('in production, a failing check still reports not ready without its detail', async () => {
    const app = await build(
      { readinessChecks: { database: () => new Promise<CheckResult>(() => {}) } },
      { nodeEnv: 'production', readinessTimeoutMs: 20 },
    );
    const response = await app.inject({ method: 'GET', url: '/v1/health/ready' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      status: 'not_ready',
      checks: { database: { status: 'fail' } },
    });
    await app.close();
  });

  it('in production, the API description is not public (KI-14)', async () => {
    const app = await build({}, { nodeEnv: 'production' });
    const response = await app.inject({ method: 'GET', url: '/v1/openapi.json' });
    expect(response.statusCode).toBe(404);
    expect(response.body).not.toContain('paths');
    await app.close();
  });

  it('serves OpenAPI', async () => {
    const app = await build();
    const response = await app.inject({ method: 'GET', url: '/v1/openapi.json' });
    expect(response.statusCode).toBe(200);
    expect(response.json().paths['/v1/health']).toBeDefined();
    await app.close();
  });
});
