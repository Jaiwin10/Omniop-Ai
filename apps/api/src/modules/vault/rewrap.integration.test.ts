import { randomBytes } from 'node:crypto';
import { createDatabase, providerKeys } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, insertInvite, uniqueEmail } from '../../testing/harness';
import { openKey } from '../prooflab/keys';
import { rewrapStoredKeys } from './rewrap';
import { createVault, keyIdOf, type Sealed } from './vault';

const databaseUrl = process.env.DATABASE_URL;
const SECRET_A = 'sk-live-rotation-aaaaaaaaaaaaaaaa';
const SECRET_B = 'sk-ant-rotation-bbbbbbbbbbbbbbbb';
const oldKey = randomBytes(32).toString('base64');
const newKey = randomBytes(32).toString('base64');

describe.skipIf(!databaseUrl)('re-wrapping stored keys (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
  });
  afterAll(async () => {
    await database.close();
  });

  it('moves every stored key to the current master key, so the old one can be removed', async () => {
    const h = await createHarness(database, { env: { keyEncryptionKey: oldKey } });
    const first = await h.signInAs(ADMIN);
    const other = uniqueEmail('rotation');
    await insertInvite(database, other);
    const second = await h.signInAs(other);
    for (const [cookie, provider, secret] of [
      [first, 'openai', SECRET_A],
      [second, 'anthropic', SECRET_B],
    ] as const) {
      const added = await h.send(
        'PUT',
        `/v1/prooflab/keys/${provider}`,
        { apiKey: secret },
        cookie,
      );
      expect(added.statusCode).toBe(200);
    }
    await h.app.close();

    const rotated = createVault(newKey, [oldKey]);
    const report = await rewrapStoredKeys(database.db, rotated);
    expect(report).toEqual({ checked: 2, rewrapped: 2, alreadyCurrent: 0, failed: 0 });
    expect(JSON.stringify(report)).not.toContain('sk-');

    const rows = await database.db.select().from(providerKeys);
    const onlyNew = createVault(newKey);
    const opened: string[] = [];
    for (const row of rows) {
      expect((row.sealed as Sealed).keyId).toBe(keyIdOf(newKey));
      opened.push(
        (await openKey(database.db, onlyNew, row.workspaceId, row.providerId)) ?? 'missing',
      );
    }
    expect(opened.sort()).toEqual([SECRET_A, SECRET_B].sort());

    // Running it again changes nothing.
    expect(await rewrapStoredKeys(database.db, onlyNew)).toEqual({
      checked: 2,
      rewrapped: 0,
      alreadyCurrent: 2,
      failed: 0,
    });
  });

  it('counts keys no known master key opens, and leaves them untouched', async () => {
    const stranger = createVault(randomBytes(32).toString('base64'));
    const [row] = await database.db.select().from(providerKeys).limit(1);
    if (!row) throw new Error('expected a stored key');
    const foreign = stranger.seal('sk-foreign', `${row.workspaceId}:${row.providerId}`);
    await database.db.update(providerKeys).set({ sealed: foreign });

    const report = await rewrapStoredKeys(database.db, createVault(newKey, [oldKey]));
    expect(report).toEqual({ checked: 2, rewrapped: 0, alreadyCurrent: 0, failed: 2 });
    const after = await database.db.select().from(providerKeys);
    for (const r of after) expect(r.sealed).toEqual(foreign);
  });
});
