import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';
import { addBriefVersion, createProject, setStatus } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;
const SECRET = 'sk-live-numbat-0123456789abcdef';
const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../../packages/registry/fixtures/${name}`, import.meta.url),
      'utf8',
    ),
  );
const brief = {
  summary: 'A support assistant that summarises tickets and takes payments.',
  capabilities: [
    { id: 'summarization' as const, origin: 'stated' as const, quote: 'summarises' },
    { id: 'payments' as const, origin: 'stated' as const, quote: 'payments' },
  ],
  monthlyUsers: { value: 1000, origin: 'stated' as const, quote: '1,000 users' },
  integrations: [{ value: 'Zendesk', origin: 'stated' as const, quote: 'Zendesk' }],
  constraints: [],
  skippedQuestions: [],
};

describe.skipIf(!databaseUrl)('Build handoff API (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
    for (const [source, file] of [
      [CATALOG_SOURCES[0], 'models-dev.json'],
      [CATALOG_SOURCES[1], 'litellm.json'],
    ] as const) {
      if (!source) throw new Error('missing source');
      await applyRun(database.db, {
        source,
        ...source.parse(fixture(file)),
        contentSha256: 'f',
        now: new Date(),
      });
    }
  });
  afterAll(async () => {
    await database.close();
  });

  it('approves an option into an immutable, downloadable version with nothing invented or secret', async () => {
    const h = await createHarness(database, {
      env: { keyEncryptionKey: randomBytes(32).toString('base64') },
    });
    const cookie = await h.signInAs(ADMIN);
    const viewer = (await h.get('/test/viewer', cookie)).json();
    await h.send('PUT', '/v1/prooflab/keys/anthropic', { apiKey: SECRET }, cookie);
    const project = await createProject(database.db, viewer.workspaceId, viewer.userId, {
      title: 'Support',
      description:
        'A support assistant for 1,000 users that summarises tickets, uses Zendesk and takes payments.',
      brief,
    });
    const base = `/v1/projects/${project.id}/handoffs`;

    const draft = await h.send(
      'POST',
      base,
      { architectureId: '6f1c2d1e-0000-4000-8000-000000000999' },
      cookie,
    );
    expect([draft.statusCode, draft.json().error.code]).toEqual([409, 'not_confirmed']);

    await setStatus(database.db, viewer.workspaceId, project.id, 'confirmed');
    const option = (await h.send('POST', `/v1/projects/${project.id}/blueprint`, {}, cookie)).json()
      .options[0];
    const approved = await h.send('POST', base, { architectureId: option.id }, cookie);
    expect(approved.statusCode).toBe(201);
    const first = approved.json();
    expect(first).toMatchObject({ version: 1, optionTitle: option.title });
    const file = (path: string) =>
      first.files.find((f: { path: string }) => f.path === path)?.content ?? '';
    expect(first.files).toHaveLength(15);
    expect(file('DECISION_RECEIPT.md')).toContain('requirements v1');
    expect(file('API_INVENTORY.md')).toMatch(/Zendesk[^\n]*to decide/i);
    expect(file('COST_ASSUMPTIONS.md')).toMatch(/confirmed \d{4}-\d{2}-\d{2}/);

    // Later edits leave version 1 exactly as it was; approving again makes version 2.
    await addBriefVersion(
      database.db,
      viewer.workspaceId,
      project.id,
      viewer.userId,
      {
        ...brief,
        summary: 'A support assistant that summarises tickets, in two languages.',
      },
      'edited',
    );
    const again = (await h.get(`${base}/${first.id}`, cookie)).json();
    expect(again.files).toEqual(first.files);
    await setStatus(database.db, viewer.workspaceId, project.id, 'confirmed');
    const second = (await h.send('POST', base, { architectureId: option.id }, cookie)).json();
    expect(second.version).toBe(2);
    expect(
      second.files.find((f: { path: string }) => f.path === 'DECISION_RECEIPT.md').content,
    ).toContain('requirements v2');
    expect(
      (await h.get(base, cookie)).json().handoffs.map((x: { version: number }) => x.version),
    ).toEqual([2, 1]);

    // Downloads: a zip of every file in one folder, and JSON with the frozen snapshot.
    const zip = await h.inject({
      method: 'GET',
      url: `${base}/${first.id}/download?format=zip`,
      headers: { cookie },
    });
    expect(zip.statusCode).toBe(200);
    expect(zip.headers['content-type']).toBe('application/zip');
    expect(zip.headers['content-disposition']).toMatch(
      /attachment; filename="support-handoff-v1\.zip"/,
    );
    const entries = unzipSync(new Uint8Array(zip.rawPayload));
    expect(Object.keys(entries)).toContain('support-handoff-v1/.cursor/rules/omniop.mdc');
    expect(strFromU8(entries['support-handoff-v1/DECISION_RECEIPT.md'] ?? new Uint8Array())).toBe(
      file('DECISION_RECEIPT.md'),
    );
    const json = await h.inject({
      method: 'GET',
      url: `${base}/${first.id}/download?format=json`,
      headers: { cookie },
    });
    expect(json.json().snapshot.version).toBe(1);

    for (const body of [approved.body, zip.rawPayload.toString('latin1'), json.body])
      expect(body).not.toContain(SECRET);

    // Another workspace sees nothing.
    const email = uniqueEmail('outsider');
    await h.send('POST', '/v1/admin/invites', { email }, cookie);
    const outsider = await h.signInAs(email);
    expect((await h.get(`${base}/${first.id}`, outsider)).statusCode).toBe(404);
    expect(
      (
        await h.inject({
          method: 'GET',
          url: `${base}/${first.id}/download?format=zip`,
          headers: { cookie: outsider },
        })
      ).statusCode,
    ).toBe(404);
    expect((await h.get(base, outsider)).statusCode).toBe(404);
    await h.app.close();
  });
});
