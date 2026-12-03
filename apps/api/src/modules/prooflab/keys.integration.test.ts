import { randomBytes } from 'node:crypto';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { createLogger } from '@omniop/observability';
import { createFakeProvider } from '@omniop/providers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';
import { createProject } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;
const SECRET = 'sk-live-quokka-0123456789abcdef';
const keyEncryptionKey = randomBytes(32).toString('base64');
const brief = {
  summary: 'A support assistant.',
  capabilities: [],
  integrations: [],
  constraints: [],
  skippedQuestions: [],
};
const taskSet = {
  instructions: 'Answer with the city name only.',
  maxOutputTokens: 64,
  cases: [
    { id: 'france', input: 'Capital of France?', expected: { kind: 'exact', value: 'Paris' } },
    {
      id: 'policy',
      input: 'Can I get a refund?',
      expected: { kind: 'contains', all: ['refund'], none: ['guarantee'] },
    },
  ],
};

describe.skipIf(!databaseUrl)(
  'ProofLab keys and task sets (requires a *_test DATABASE_URL)',
  () => {
    const url = databaseUrl ?? '';
    const database = createDatabase(url, { max: 4 });

    beforeAll(async () => {
      await resetTestDatabase(url);
    });
    afterAll(async () => {
      await database.close();
    });

    it('stores a checked key encrypted and never shows, logs or exports it', async () => {
      const lines: string[] = [];
      const logger = createLogger({
        name: 'api',
        level: 'trace',
        destination: { write: (line: string) => void lines.push(line) },
      });
      const checked: string[] = [];
      const h = await createHarness(database, {
        env: { keyEncryptionKey },
        logger,
        byokProvider: (providerId, apiKey) => {
          checked.push(`${providerId}:${apiKey === SECRET}`);
          return createFakeProvider({ delayMs: 0 });
        },
      });
      const cookie = await h.signInAs(ADMIN);

      expect((await h.get('/v1/prooflab/keys', cookie)).json()).toEqual({ keys: [], canAdd: true });
      const unknown = await h.send('PUT', '/v1/prooflab/keys/deepseek', { apiKey: SECRET }, cookie);
      expect(unknown.statusCode).toBe(400);

      const added = await h.send(
        'PUT',
        '/v1/prooflab/keys/openai',
        { apiKey: SECRET, label: 'Team key' },
        cookie,
      );
      expect(added.statusCode).toBe(200);
      expect(checked).toEqual(['openai:true']);
      expect(added.body).not.toContain(SECRET);
      const listed = await h.get('/v1/prooflab/keys', cookie);
      expect(listed.json().keys).toEqual([
        expect.objectContaining({ providerId: 'openai', label: 'Team key', lastUsedAt: null }),
      ]);
      expect(listed.body).not.toContain(SECRET);

      const { rows } = await database.pool.query(
        'select sealed::text as sealed from provider_keys',
      );
      expect(rows[0].sealed).not.toContain(SECRET);
      expect(rows[0].sealed).not.toContain('quokka');

      const exported = await h.get('/v1/me/export', cookie);
      expect(exported.body).not.toContain(SECRET);
      expect(exported.json().workspaces[0].providerKeys).toEqual([
        expect.objectContaining({ providerId: 'openai', label: 'Team key' }),
      ]);

      expect(lines.join('\n')).not.toContain(SECRET);
      expect(lines.join('\n')).not.toContain('quokka');

      expect(
        (await h.send('DELETE', '/v1/prooflab/keys/openai', undefined, cookie)).statusCode,
      ).toBe(204);
      expect((await h.get('/v1/prooflab/keys', cookie)).json().keys).toEqual([]);
      await h.app.close();
    });

    it('refuses a key the provider rejects, and keys when no master key is configured', async () => {
      const rejecting = await createHarness(database, {
        env: { keyEncryptionKey },
        byokProvider: () => ({ ...createFakeProvider({ delayMs: 0 }), health: async () => false }),
      });
      const cookie = await rejecting.signInAs(ADMIN);
      const rejected = await rejecting.send(
        'PUT',
        '/v1/prooflab/keys/anthropic',
        { apiKey: SECRET },
        cookie,
      );
      expect([rejected.statusCode, rejected.json().error.code]).toEqual([400, 'key_rejected']);
      expect(rejected.body).not.toContain(SECRET);
      await rejecting.app.close();

      const unconfigured = await createHarness(database);
      const other = await unconfigured.signInAs(ADMIN);
      expect((await unconfigured.get('/v1/prooflab/keys', other)).json().canAdd).toBe(false);
      const refused = await unconfigured.send(
        'PUT',
        '/v1/prooflab/keys/openai',
        { apiKey: SECRET },
        other,
      );
      expect([refused.statusCode, refused.json().error.code]).toEqual([503, 'keys_unavailable']);
      await unconfigured.app.close();
    });

    it('saves a validated task set per project, visible only in its workspace', async () => {
      const h = await createHarness(database, { env: { keyEncryptionKey } });
      const cookie = await h.signInAs(ADMIN);
      const viewer = (await h.get('/test/viewer', cookie)).json();
      const project = await createProject(database.db, viewer.workspaceId, viewer.userId, {
        title: 'Support',
        description: 'A support assistant.',
        brief,
      });
      const path = `/v1/projects/${project.id}/prooflab/set`;
      expect((await h.get(path, cookie)).json()).toEqual({ taskSet: null });
      const bad = await h.send('PUT', path, { ...taskSet, cases: [] }, cookie);
      expect(bad.statusCode).toBe(400);
      expect((await h.send('PUT', path, taskSet, cookie)).statusCode).toBe(200);
      expect((await h.get(path, cookie)).json().taskSet).toEqual(taskSet);

      const email = uniqueEmail('outsider');
      await h.send('POST', '/v1/admin/invites', { email }, cookie);
      const outsider = await h.signInAs(email);
      expect((await h.get(path, outsider)).statusCode).toBe(404);
      expect((await h.send('PUT', path, taskSet, outsider)).statusCode).toBe(404);
      await h.app.close();
    });
  },
);
