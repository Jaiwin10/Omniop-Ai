import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import type { App } from '../../app';
import { registerCodeCheckRoutes } from './routes';

const serve = (file: URL) => {
  const app = Fastify() as unknown as App;
  registerCodeCheckRoutes(app, { webOrigin: 'https://omniop.test', file });
  return app;
};

describe('the downloadable check', () => {
  it('comes with the address of the Omniop that serves it', async () => {
    const path = join(await mkdtemp(join(tmpdir(), 'omniop-')), 'check.mjs');
    await writeFile(path, 'const SERVER = "__OMNIOP_SERVER__";');
    const app = serve(pathToFileURL(path));
    const response = await app.inject('/v1/omniop-check.mjs');
    expect(response.headers['content-type']).toContain('text/javascript');
    expect(response.body).toBe('const SERVER = "https://omniop.test";');
    await app.close();
  });

  it('says so when it has not been built', async () => {
    const app = serve(new URL('file:///nowhere/check.mjs'));
    expect((await app.inject('/v1/omniop-check.mjs')).statusCode).toBe(404);
    await app.close();
  });
});
