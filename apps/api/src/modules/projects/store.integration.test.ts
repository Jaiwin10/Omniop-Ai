import type { ProjectBrief } from '@omniop/contracts';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addBriefVersion,
  createProject,
  deleteProject,
  getProject,
  listProjects,
  setStatus,
} from './store';

const databaseUrl = process.env.DATABASE_URL;
const brief = (summary: string): ProjectBrief => ({
  summary,
  capabilities: [{ id: 'summarization', origin: 'stated', quote: 'summaries' }],
  integrations: [],
  constraints: [],
  skippedQuestions: [],
});

describe.skipIf(!databaseUrl)('project storage (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });
  const db = database.db;
  let ana = { user: '', ws: '' };
  let ben = { user: '', ws: '' };

  async function person(name: string) {
    const { rows: u } = await database.pool.query(
      `insert into users (name, email, email_verified) values ($1, $2, true) returning id`,
      [name, `${name}@example.test`],
    );
    const { rows: w } = await database.pool.query(
      `insert into workspaces (name) values ('P') returning id`,
    );
    return { user: u[0].id as string, ws: w[0].id as string };
  }

  beforeAll(async () => {
    await resetTestDatabase(url);
    ana = await person('ana');
    ben = await person('ben');
  });

  afterAll(async () => {
    await database.close();
  });

  it('versions the brief and returns the latest', async () => {
    const project = await createProject(db, ana.ws, ana.user, {
      title: 'Support assistant',
      description: 'A support assistant that writes summaries.',
      brief: brief('First'),
    });
    expect(project.version).toBe(1);
    await addBriefVersion(db, ana.ws, project.id, ana.user, brief('Second'), 'edited');
    const latest = await getProject(db, ana.ws, project.id);
    expect(latest).toMatchObject({
      version: 2,
      brief: { summary: 'Second' },
      source: 'edited',
      status: 'draft',
    });
    await setStatus(db, ana.ws, project.id, 'confirmed');
    expect((await getProject(db, ana.ws, project.id))?.status).toBe('confirmed');
  });

  it("another workspace's project is invisible to every operation, even by id", async () => {
    const project = await createProject(db, ana.ws, ana.user, {
      title: 'Private',
      description: 'Private plan',
      brief: brief('Mine'),
    });
    expect(await getProject(db, ben.ws, project.id)).toBeNull();
    expect((await listProjects(db, ben.ws)).map((p) => p.id)).not.toContain(project.id);
    expect(
      await addBriefVersion(db, ben.ws, project.id, ben.user, brief('Hijack'), 'edited'),
    ).toBeNull();
    expect(await setStatus(db, ben.ws, project.id, 'confirmed')).toBe(false);
    expect(await deleteProject(db, ben.ws, project.id)).toBe(false);
    expect((await getProject(db, ana.ws, project.id))?.brief.summary).toBe('Mine');
  });

  it('lists newest first and deletes with every version', async () => {
    const owner = await person('cara');
    const a = await createProject(db, owner.ws, owner.user, {
      title: 'A',
      description: 'a',
      brief: brief('a'),
    });
    const b = await createProject(db, owner.ws, owner.user, {
      title: 'B',
      description: 'b',
      brief: brief('b'),
    });
    expect((await listProjects(db, owner.ws)).map((p) => p.title)).toEqual(['B', 'A']);
    expect(await deleteProject(db, owner.ws, a.id)).toBe(true);
    const { rows } = await database.pool.query(
      'select count(*)::int as n from project_briefs where project_id = $1',
      [a.id],
    );
    expect(rows[0].n).toBe(0);
    expect((await listProjects(db, owner.ws)).map((p) => p.id)).toEqual([b.id]);
  });
});
