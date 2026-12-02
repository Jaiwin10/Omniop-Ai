import { describe, expect, it } from 'vitest';
import { EnvValidationError, loadServerEnv } from './env';

const DATABASE_URL = 'postgres://u:p@localhost:5432/db';

function captureError(fn: () => unknown): EnvValidationError {
  try {
    fn();
  } catch (error) {
    if (error instanceof EnvValidationError) return error;
    throw error;
  }
  throw new Error('expected loadServerEnv to throw');
}

describe('loadServerEnv', () => {
  it('applies defaults', () => {
    const env = loadServerEnv({ DATABASE_URL });
    expect(env.apiPort).toBe(4000);
    expect(env.aiMonthlyHardLimitUsd).toBe('10');
    expect(env.readinessTimeoutMs).toBe(2000);
    expect(env.workerHeartbeatCron).toBe('*/5 * * * *');
    expect(env.nodeEnv).toBe('development');
    expect(env.databaseUrl).toBe(DATABASE_URL);
  });

  it('requires DATABASE_URL', () => {
    const error = captureError(() => loadServerEnv({}));
    expect(error.issues).toContainEqual(expect.objectContaining({ variable: 'DATABASE_URL' }));
  });

  it('rejects invalid values without echoing them', () => {
    const error = captureError(() =>
      loadServerEnv({
        DATABASE_URL: 'mysql://user:SuperSecret123@h/db',
        AI_MONTHLY_HARD_LIMIT_USD: '-5',
        API_PORT: '70000',
      }),
    );
    const variables = error.issues.map((issue) => issue.variable);
    expect(variables).toEqual(
      expect.arrayContaining(['DATABASE_URL', 'AI_MONTHLY_HARD_LIMIT_USD', 'API_PORT']),
    );
    expect(error.message).not.toContain('SuperSecret123');
    expect(JSON.stringify(error.issues)).not.toContain('SuperSecret123');
  });

  it('accepts a decimal spending cap', () => {
    expect(
      loadServerEnv({ DATABASE_URL, AI_MONTHLY_HARD_LIMIT_USD: '12.50' }).aiMonthlyHardLimitUsd,
    ).toBe('12.50');
    expect(() => loadServerEnv({ DATABASE_URL, AI_MONTHLY_HARD_LIMIT_USD: 'abc' })).toThrow(
      EnvValidationError,
    );
  });
});
