import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, insertInvite, uniqueEmail } from '../../testing/harness';

const databaseUrl = process.env.DATABASE_URL;
const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../../packages/registry/fixtures/${name}`, import.meta.url),
      'utf8',
    ),
  );

describe.skipIf(!databaseUrl)('registry API (requires a *_test DATABASE_URL)', () => {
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
        contentSha256: 'fixture',
        now: new Date(),
      });
    }
  });

  afterAll(async () => {
    await database.close();
  });

  async function member(h: Awaited<ReturnType<typeof createHarness>>) {
    const email = uniqueEmail('reader');
    await insertInvite(database, email);
    return h.signInAs(email);
  }

  it('finds an offering with each value, its sources and their dates', async () => {
    const h = await createHarness(database);
    const cookie = await member(h);
    const response = await h.get('/v1/registry/offerings?q=gemini-2.5-flash', cookie);
    expect(response.statusCode).toBe(200);
    const offering = response
      .json()
      .offerings.find((o: { modelKey: string }) => o.modelKey === 'gemini-2.5-flash');
    expect(offering).toMatchObject({
      providerId: 'google',
      providerName: 'Google',
      disputed: false,
    });
    expect(offering.fields.input_price).toMatchObject({
      value: '0.3',
      status: 'agreed',
      stale: false,
    });
    expect(offering.fields.input_price.sources).toHaveLength(2);
    expect(offering.fields.input_price.sources[0].lastConfirmedAt).toMatch(/^\d{4}-/);
    await h.app.close();
  });

  it('shows prices the sources disagree on as disputed, without picking one', async () => {
    const h = await createHarness(database);
    const cookie = await member(h);
    const response = await h.get('/v1/registry/offerings?q=gemini-2.5-pro', cookie);
    const offering = response.json().offerings[0];
    expect(offering.disputed).toBe(true);
    expect(offering.fields.input_price).toMatchObject({ value: null, status: 'disputed' });
    await h.app.close();
  });

  it('needs a session to read, and an admin for the queue', async () => {
    const h = await createHarness(database);
    expect((await h.get('/v1/registry/offerings')).statusCode).toBe(401);
    const cookie = await member(h);
    expect((await h.get('/v1/admin/registry/disputes', cookie)).statusCode).toBe(403);
    expect((await h.get('/v1/admin/registry/runs', cookie)).statusCode).toBe(403);
    await h.app.close();
  });

  it('lists runs and open disputes with prices first', async () => {
    const h = await createHarness(database);
    const admin = await h.signInAs(ADMIN);
    const runs = (await h.get('/v1/admin/registry/runs', admin)).json();
    expect(
      runs.latest.map((r: { sourceId: string; status: string }) => [r.sourceId, r.status]),
    ).toEqual(
      expect.arrayContaining([
        ['models-dev', 'succeeded'],
        ['litellm', 'succeeded'],
      ]),
    );
    const queue = (await h.get('/v1/admin/registry/disputes', admin)).json();
    expect(queue.disputes[0].field).toMatch(/price$/);
    expect(queue.disputes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ modelKey: 'gemini-2.5-pro', field: 'input_price' }),
      ]),
    );
    expect(queue.byField.input_price).toBeGreaterThanOrEqual(1);
    await h.app.close();
  });

  it('resolves a dispute with an official https page, and the value becomes verified', async () => {
    const h = await createHarness(database);
    const admin = await h.signInAs(ADMIN);
    const queue = (await h.get('/v1/admin/registry/disputes', admin)).json();
    const dispute = queue.disputes.find(
      (d: { modelKey: string; field: string }) =>
        d.modelKey === 'gemini-2.5-pro' && d.field === 'input_price',
    );
    const path = `/v1/admin/registry/disputes/${dispute.id}/resolve`;
    const official = 'https://ai.google.dev/gemini-api/docs/pricing';
    expect(
      (await h.send('POST', path, { value: '1.25', evidenceUrl: 'http://x.test' }, admin))
        .statusCode,
    ).toBe(400);
    expect(
      (await h.send('POST', path, { value: 'abc', evidenceUrl: official }, admin)).statusCode,
    ).toBe(400);
    const resolved = await h.send(
      'POST',
      path,
      { value: '1.250', evidenceUrl: official, note: 'Checked the pricing page' },
      admin,
    );
    expect(resolved.statusCode).toBe(200);
    expect(
      (await h.send('POST', path, { value: '1.25', evidenceUrl: official }, admin)).statusCode,
    ).toBe(409);

    const offering = (await h.get('/v1/registry/offerings?q=gemini-2.5-pro', admin)).json()
      .offerings[0];
    expect(offering.fields.input_price).toMatchObject({ value: '1.25', status: 'verified' });
    await h.app.close();
  });
});
