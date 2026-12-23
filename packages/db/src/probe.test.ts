import { createServer } from 'node:net';
import { describe, expect, it } from 'vitest';
import { databaseProblem } from './probe';

describe('databaseProblem', () => {
  it('gives the reason when nothing listens, without the password', async () => {
    const problem = await databaseProblem('postgres://omniop:hunter2secret@127.0.0.1:1/none', 2000);
    expect(problem).toContain('ECONNREFUSED');
    expect(problem).not.toContain('hunter2secret');
  });

  it('gives up on a database that accepts the connection and never answers', async () => {
    const server = createServer(() => {});
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as { port: number };
    const started = Date.now();
    expect(await databaseProblem(`postgres://a:b@127.0.0.1:${port}/none`, 300)).toMatch(/timeout/i);
    expect(Date.now() - started).toBeLessThan(3000);
    server.close();
  });

  it('reports an address that is not one instead of throwing', async () => {
    expect(await databaseProblem('not a database address', 500)).toEqual(expect.any(String));
  });
});
