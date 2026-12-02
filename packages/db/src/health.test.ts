import { describe, expect, it } from 'vitest';
import { checkDatabase, checkVectorExtension, type Queryable } from './health';

const resolvingWith = (rows: unknown[]): Queryable => ({ query: async () => ({ rows }) });
const rejectingWith = (message: string): Queryable => ({
  query: async () => {
    throw new Error(message);
  },
});

describe('checkDatabase', () => {
  it('passes when the query resolves', async () => {
    const result = await checkDatabase(resolvingWith([{ '?column?': 1 }]));
    expect(result.status).toBe('pass');
    expect(typeof result.latencyMs).toBe('number');
  });

  it('fails without exposing the raw error', async () => {
    const result = await checkDatabase(rejectingWith('password authentication failed for x'));
    expect(result).toMatchObject({ status: 'fail', detail: 'query failed' });
    expect(JSON.stringify(result)).not.toContain('password');
  });
});

describe('checkVectorExtension', () => {
  it('reports the installed version', async () => {
    const result = await checkVectorExtension(resolvingWith([{ extversion: '0.8.0' }]));
    expect(result).toMatchObject({ status: 'pass', detail: '0.8.0' });
  });

  it('fails when pgvector is not installed', async () => {
    const result = await checkVectorExtension(resolvingWith([]));
    expect(result).toMatchObject({ status: 'fail', detail: 'pgvector not installed' });
  });

  it('fails without exposing the raw error', async () => {
    const result = await checkVectorExtension(rejectingWith('connection refused 10.0.0.5'));
    expect(result).toMatchObject({ status: 'fail', detail: 'query failed' });
  });
});
