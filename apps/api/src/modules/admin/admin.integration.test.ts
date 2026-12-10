import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';
import { createProject } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;
const brief = {
  summary: 'x',
  capabilities: [],
  integrations: [],
  constraints: [],
  skippedQuestions: [],
};

describe.skipIf(!databaseUrl)(
  'admin people and system status (requires a *_test DATABASE_URL)',
  () => {
    const url = databaseUrl ?? '';
    const database = createDatabase(url, { max: 4 });

    beforeAll(async () => {
      await resetTestDatabase(url);
    });
    afterAll(async () => {
      await database.close();
    });

    it('lists people with their activity, projects, AI spend and suspension', async () => {
      const h = await createHarness(database);
      const admin = await h.signInAs(ADMIN);
      const email = uniqueEmail('builder');
      await h.send('POST', '/v1/admin/invites', { email }, admin);
      const cookie = await h.signInAs(email);
      const viewer = (await h.get('/test/viewer', cookie)).json();
      await createProject(database.db, viewer.workspaceId, viewer.userId, {
        title: 'P',
        description: 'P',
        brief,
      });
      await database.pool.query(
        `insert into ai_spend_ledger (workspace_id, user_id, workflow, provider_id, model_key, status, reserved_usd, actual_usd, price)
       values ($1, $2, 'chat', 'google', 'm', 'settled', 0.5, 0.25, '{}')`,
        [viewer.workspaceId, viewer.userId],
      );
      await h.send('POST', `/v1/admin/people/${viewer.userId}/suspend`, {}, admin);

      const people = (await h.get('/v1/admin/people', admin)).json().people;
      const person = people.find((p: { email: string }) => p.email === email);
      expect(person).toMatchObject({
        id: viewer.userId,
        projects: 1,
        aiUsdThisMonth: '0.250000000',
        suspended: true,
        isAdmin: false,
      });
      expect(person.lastActiveAt).not.toBeNull();
      expect(people.find((p: { email: string }) => p.email === ADMIN)?.isAdmin).toBe(true);
      await h.app.close();
    });

    it('reports system status with request metrics that never contain paths or contents', async () => {
      const h = await createHarness(database);
      const admin = await h.signInAs(ADMIN);
      await h.get('/v1/drafts/secret-draft-name', admin);
      await h.get('/v1/projects/6f1c2d1e-0000-4000-8000-000000000123', admin);
      const status = await h.get('/v1/admin/system', admin);
      expect(status.statusCode).toBe(200);
      const body = status.json();
      expect(body).toMatchObject({
        database: 'ok',
        registry: expect.any(Array),
        proofRunsRunning: 0,
        openFeedback: 0,
        aiUsdThisMonth: expect.stringMatching(/^\d+\.\d{9}$/),
        checks: {},
        keyVault: 'missing',
      });
      expect(body.uptimeSeconds).toBeGreaterThanOrEqual(0);
      const routes = body.requests.map((r: { route: string }) => r.route);
      expect(routes).toContain('GET /v1/drafts/:key');
      expect(routes).toContain('GET /v1/projects/:id');
      expect(status.body).not.toContain('secret-draft-name');
      expect(status.body).not.toContain('000000000123');
      const project = body.requests.find(
        (r: { route: string }) => r.route === 'GET /v1/projects/:id',
      );
      expect(project).toMatchObject({ count: 1, clientErrors: 1, serverErrors: 0 });
      expect(project.p95Ms).toBeGreaterThanOrEqual(0);
      await h.app.close();
    });

    it('tells admins when the key vault is configured, never the key', async () => {
      const key = Buffer.alloc(32, 7).toString('base64');
      const h = await createHarness(database, { env: { keyEncryptionKey: key } });
      const admin = await h.signInAs(ADMIN);
      const status = await h.get('/v1/admin/system', admin);
      expect(status.json().keyVault).toBe('configured');
      expect(status.body).not.toContain(key);
      await h.app.close();
    });
  },
);
