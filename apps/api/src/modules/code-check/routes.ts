import { readFile } from 'node:fs/promises';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';

/** Built next to the server (`dist/download`). */
const BUILT = new URL('./download/omniop-check.mjs', import.meta.url);

/**
 * The code check as one file, for terminals, editors, coding tools and GitHub. It knows the address
 * it was downloaded from, so it looks model names up in the same Omniop.
 */
export function registerCodeCheckRoutes(app: App, deps: { webOrigin: string; file?: URL }): void {
  let script: string | undefined;
  app.get('/v1/omniop-check.mjs', { schema: { hide: true } }, async (request, reply) => {
    try {
      script ??= (await readFile(deps.file ?? BUILT, 'utf8')).replace(
        /__OMNIOP_SERVER__/g,
        deps.webOrigin,
      );
    } catch {
      return reply
        .code(404)
        .send(errorBody('not_found', 'The check is only there after a build.', request.id));
    }
    return reply
      .type('text/javascript; charset=utf-8')
      .header('cache-control', 'public, max-age=300')
      .send(script);
  });
}
