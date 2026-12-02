import { describe, expect, it } from 'vitest';
import { createLogger, redactConnectionString } from './logger';

function memoryDestination() {
  const lines: string[] = [];
  return {
    lines,
    destination: {
      write(chunk: string) {
        lines.push(chunk);
      },
    },
  };
}

describe('createLogger', () => {
  it('redacts secrets', () => {
    const { lines, destination } = memoryDestination();
    const logger = createLogger({ name: 'test', destination });
    logger.info(
      {
        apiKey: 'k1',
        password: 'p1',
        token: 't1',
        headers: { authorization: 'Bearer x', cookie: 'c=1' },
        nested: { secret: 's1' },
      },
      'sensitive payload',
    );
    const output = lines.join('');
    for (const secret of ['k1', 'p1', 't1', 'Bearer x', 'c=1', 's1']) {
      expect(output).not.toContain(`"${secret}"`);
    }
    expect(output).toContain('[redacted]');
  });

  it('includes service name', () => {
    const { lines, destination } = memoryDestination();
    createLogger({ name: 'api', destination }).info('hello');
    const record = JSON.parse(lines[0] ?? '{}') as Record<string, unknown>;
    expect(record.service).toBe('api');
    expect(record.msg).toBe('hello');
    expect(typeof record.time).toBe('string');
  });
});

describe('request logs', () => {
  it('keep the path and drop the query string, which can carry emails or one-time codes', () => {
    const { lines, destination } = memoryDestination();
    const logger = createLogger({ name: 'test', destination });
    logger.info(
      { req: { method: 'GET', url: '/v1/dev/mailbox?to=ana%40example.com', headers: {} } },
      'incoming request',
    );
    const record = JSON.parse(lines.join(''));
    expect(record.req).toEqual({ method: 'GET', url: '/v1/dev/mailbox' });
  });
});

describe('redactConnectionString', () => {
  it('masks connection-string passwords', () => {
    expect(redactConnectionString('postgres://omniop:hunter2@db:5432/x')).toBe(
      'postgres://omniop:***@db:5432/x',
    );
  });

  it('returns URLs without a password unchanged', () => {
    expect(redactConnectionString('postgres://db:5432/x')).toBe('postgres://db:5432/x');
  });
});
