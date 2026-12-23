import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';
import { createProject } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;
const brief = {
  summary: 'A support assistant.',
  capabilities: [{ id: 'summarization' as const, origin: 'stated' as const, quote: 'summaries' }],
  requestsPerUserPerMonth: { value: 12, origin: 'answered' as const },
  integrations: [],
  constraints: [],
  skippedQuestions: [],
};
const figures = {
  pricePerCustomer: '19.99',
  payingPercent: 5,
  paymentFeePercent: 2.9,
  paymentFeeFixed: '0.30',
  hostingMonthly: '40',
  otherMonthly: '0',
};

describe.skipIf(!databaseUrl)('project economics API (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
  });
  afterAll(async () => {
    await database.close();
  });

  it('starts from nothing entered, saves the figures and reads them back', async () => {
    const h = await createHarness(database);
    const cookie = await h.signInAs(ADMIN);
    const viewer = (await h.get('/test/viewer', cookie)).json();
    const project = await createProject(database.db, viewer.workspaceId, viewer.userId, {
      title: 'Support',
      description: 'A support assistant.',
      brief,
    });
    const path = `/v1/projects/${project.id}/economics`;

    const initial = await h.get(path, cookie);
    expect(initial.statusCode).toBe(200);
    expect(initial.json()).toMatchObject({
      saved: false,
      usesPerPerson: 12,
      usesOrigin: 'answered',
      inputs: { pricePerCustomer: '0', hostingMonthly: '0' },
    });

    const bad = await h.send('PUT', path, { ...figures, payingPercent: 140 }, cookie);
    expect(bad.statusCode).toBe(400);

    const saved = await h.send('PUT', path, figures, cookie);
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({ saved: true, inputs: figures });
    await h.send('PUT', path, { ...figures, hostingMonthly: '55.50' }, cookie);
    expect((await h.get(path, cookie)).json().inputs.hostingMonthly).toBe('55.50');

    // Figures can be in another currency Omniop has rates for, and in no other.
    const rupees = await h.send('PUT', path, { ...figures, currency: 'INR' }, cookie);
    expect(rupees.json().inputs.currency).toBe('INR');
    expect((await h.send('PUT', path, { ...figures, currency: 'JPY' }, cookie)).statusCode).toBe(
      400,
    );
    await h.send('PUT', path, { ...figures, hostingMonthly: '55.50' }, cookie);

    const exported = (await h.get('/v1/me/export', cookie)).json();
    const mine = exported.workspaces[0].projects.find((p: { id: string }) => p.id === project.id);
    expect(mine.economics).toMatchObject({ hostingMonthly: '55.50' });

    // Another person's workspace sees and changes nothing.
    const email = uniqueEmail('other');
    await h.send('POST', '/v1/admin/invites', { email }, cookie);
    const other = await h.signInAs(email);
    expect((await h.get(path, other)).statusCode).toBe(404);
    expect((await h.send('PUT', path, figures, other)).statusCode).toBe(404);
    expect(
      (await h.get(`/v1/projects/6f1c2d1e-0000-4000-8000-000000000999/economics`, cookie))
        .statusCode,
    ).toBe(404);
    await h.app.close();
  });
});
