import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail, WEB_ORIGIN } from './testing/harness';

const databaseUrl = process.env.DATABASE_URL;
const UUID = '6f1c2d1e-0000-4000-8000-000000000999';

describe.skipIf(!databaseUrl)(
  'security (threat-model tests; requires a *_test DATABASE_URL)',
  () => {
    const url = databaseUrl ?? '';
    const database = createDatabase(url, { max: 4 });

    beforeAll(async () => {
      await resetTestDatabase(url);
    });
    afterAll(async () => {
      await database.close();
    });

    async function member(
      h: Awaited<ReturnType<typeof createHarness>>,
      admin: string,
      name: string,
    ) {
      const email = uniqueEmail(name);
      await h.send('POST', '/v1/admin/invites', { email }, admin);
      return { email, cookie: await h.signInAs(email) };
    }

    it('every admin route refuses people who are not admins', async () => {
      const h = await createHarness(database);
      const admin = await h.signInAs(ADMIN);
      const person = await member(h, admin, 'nosy');
      const routes = [
        ...h.app.printRoutes({ commonPrefix: false }).matchAll(/(\/v1\/admin\S*) \(([^)]+)\)/g),
      ];
      expect(routes.length).toBeGreaterThan(5);
      for (const [, path, methods] of routes) {
        for (const method of (methods ?? '')
          .split(', ')
          .filter((m) => m !== 'HEAD' && m !== 'OPTIONS')) {
          const target = (path ?? '').replace(/:[A-Za-z]+/g, UUID);
          const response = await h.inject({
            method: method as 'GET',
            url: target,
            headers: { cookie: person.cookie, origin: WEB_ORIGIN },
            ...(method === 'GET' ? {} : { payload: {} }),
          });
          expect([401, 403], `${method} ${target}`).toContain(response.statusCode);
        }
      }
      await h.app.close();
    });

    it('refuses cross-site changes and oversized bodies', async () => {
      const h = await createHarness(database);
      const admin = await h.signInAs(ADMIN);
      const crossSite = await h.inject({
        method: 'PUT',
        url: '/v1/drafts/welcome',
        headers: { cookie: admin, origin: 'https://evil.example' },
        payload: { text: 'x' },
      });
      expect([crossSite.statusCode, crossSite.json().error.code]).toEqual([
        403,
        'forbidden_origin',
      ]);
      const huge = await h.send(
        'PUT',
        '/v1/drafts/welcome',
        { text: 'x'.repeat(2_000_000) },
        admin,
      );
      expect(huge.statusCode).toBe(413);
      await h.app.close();
    });

    it('signing out everywhere ends every other session', async () => {
      const h = await createHarness(database);
      const admin = await h.signInAs(ADMIN);
      const email = uniqueEmail('traveller');
      await h.send('POST', '/v1/admin/invites', { email }, admin);
      const laptop = await h.signInAs(email);
      const phone = await h.signInAs(email);
      expect((await h.get('/v1/me', phone)).statusCode).toBe(200);
      const revoked = await h.send('POST', '/v1/auth/revoke-other-sessions', {}, laptop);
      expect(revoked.statusCode).toBe(200);
      expect((await h.get('/v1/me', phone)).statusCode).toBe(401);
      expect((await h.get('/v1/me', laptop)).statusCode).toBe(200);
      await h.app.close();
    });

    it('a suspended person is signed out, cannot sign in again, and can be restored', async () => {
      const h = await createHarness(database);
      const admin = await h.signInAs(ADMIN);
      const person = await member(h, admin, 'suspended');
      const id = (await h.get('/v1/me', person.cookie)).json().user.id;

      const suspended = await h.send('POST', `/v1/admin/people/${id}/suspend`, {}, admin);
      expect(suspended.statusCode).toBe(200);
      expect((await h.get('/v1/me', person.cookie)).statusCode).toBe(401);
      const code = await h.sendCode(person.email);
      expect(code.statusCode).toBe(403);
      expect(code.json().code).toBe('ACCOUNT_SUSPENDED');

      // Admins cannot be suspended (they come from configuration).
      const adminId = (await h.get('/v1/me', admin)).json().user.id;
      expect(
        (await h.send('POST', `/v1/admin/people/${adminId}/suspend`, {}, admin)).statusCode,
      ).toBe(409);

      expect((await h.send('POST', `/v1/admin/people/${id}/restore`, {}, admin)).statusCode).toBe(
        200,
      );
      // A fresh client: sign-in codes are limited to three a minute per address.
      const later = await createHarness(database);
      expect((await later.get('/v1/me', await later.signInAs(person.email))).statusCode).toBe(200);
      await later.app.close();
      await h.app.close();
    });
  },
);
