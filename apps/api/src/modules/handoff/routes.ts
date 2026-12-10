import { HandoffSnapshot, type HandoffSummary, type HandoffView } from '@omniop/contracts';
import { type Database, handoffs } from '@omniop/db';
import { buildHandoff } from '@omniop/handoff';
import { and, desc, eq, max } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { strToU8, zipSync } from 'fflate';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import type { Quotas } from '../plans/quotas';
import { getProject } from '../projects/store';
import { assembleSnapshot } from './snapshot';

const Id = z.object({ id: z.uuid() });
const HandoffId = z.object({ id: z.uuid(), handoffId: z.uuid() });
const slug = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'project';

function summaryOf(row: {
  id: string;
  version: number;
  snapshot: unknown;
}): HandoffSummary & { snapshot: HandoffSnapshot } {
  const snapshot = HandoffSnapshot.parse(row.snapshot);
  return {
    id: row.id,
    version: row.version,
    optionTitle: snapshot.design.option.title,
    approvedAt: snapshot.approvedAt,
    approvedBy: snapshot.approvedBy,
    snapshot,
  };
}

/** Approved options as numbered, immutable handoff packages, viewable and downloadable. */
export function registerHandoffRoutes(
  app: App,
  deps: { db: Database; now: () => Date; quotas: Quotas },
): void {
  const { requireViewer, requireSameOrigin } = app.guards;
  const notFound = (request: FastifyRequest, reply: FastifyReply) =>
    reply.code(404).send(errorBody('not_found', 'Not found.', request.id));

  async function load(workspaceId: string, projectId: string, handoffId: string) {
    const [row] = await deps.db
      .select()
      .from(handoffs)
      .where(
        and(
          eq(handoffs.id, handoffId),
          eq(handoffs.workspaceId, workspaceId),
          eq(handoffs.projectId, projectId),
        ),
      );
    return row ? summaryOf(row) : null;
  }
  const view = ({
    snapshot,
    ...summary
  }: HandoffSummary & { snapshot: HandoffSnapshot }): HandoffView => ({
    ...summary,
    files: buildHandoff(snapshot),
  });

  app.post(
    '/v1/projects/:id/handoffs',
    {
      preHandler: [requireSameOrigin, requireViewer],
      schema: { params: Id, body: z.object({ architectureId: z.uuid() }) },
    },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const project = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!project) return notFound(request, reply);
      if (project.status !== 'confirmed') {
        return reply
          .code(409)
          .send(
            errorBody(
              'not_confirmed',
              'Confirm the requirements before approving an option.',
              request.id,
            ),
          );
      }
      const quota = await deps.quotas.check('handoffsPerDay', viewer.workspaceId);
      if (quota) return reply.code(409).send(errorBody('quota_reached', quota.message, request.id));
      const [last] = await deps.db
        .select({ version: max(handoffs.version) })
        .from(handoffs)
        .where(
          and(eq(handoffs.workspaceId, viewer.workspaceId), eq(handoffs.projectId, project.id)),
        );
      const version = (last?.version ?? 0) + 1;
      const snapshot = await assembleSnapshot(deps.db, {
        workspaceId: viewer.workspaceId,
        userId: viewer.userId,
        project,
        architectureId: request.body.architectureId,
        version,
        now: deps.now(),
      });
      if (!snapshot) return notFound(request, reply);
      const [row] = await deps.db
        .insert(handoffs)
        .values({
          workspaceId: viewer.workspaceId,
          projectId: project.id,
          version,
          snapshot,
          approvedBy: viewer.userId,
          createdAt: deps.now(),
        })
        .returning();
      if (!row) throw new Error('handoff not saved');
      return reply.code(201).send(view(summaryOf(row)));
    },
  );

  app.get(
    '/v1/projects/:id/handoffs',
    { preHandler: requireViewer, schema: { params: Id } },
    async (request, reply) => {
      const { workspaceId } = viewerOf(request);
      const project = await getProject(deps.db, workspaceId, request.params.id);
      if (!project) return notFound(request, reply);
      const rows = await deps.db
        .select()
        .from(handoffs)
        .where(and(eq(handoffs.workspaceId, workspaceId), eq(handoffs.projectId, project.id)))
        .orderBy(desc(handoffs.version));
      return {
        handoffs: rows.map((r) => {
          const { snapshot: _s, ...summary } = summaryOf(r);
          return summary;
        }),
      };
    },
  );

  app.get(
    '/v1/projects/:id/handoffs/:handoffId',
    { preHandler: requireViewer, schema: { params: HandoffId } },
    async (request, reply) => {
      const found = await load(
        viewerOf(request).workspaceId,
        request.params.id,
        request.params.handoffId,
      );
      return found ? view(found) : notFound(request, reply);
    },
  );

  app.get(
    '/v1/projects/:id/handoffs/:handoffId/download',
    {
      preHandler: requireViewer,
      schema: {
        params: HandoffId,
        querystring: z.object({ format: z.enum(['zip', 'json']).default('zip') }),
      },
    },
    async (request, reply) => {
      const found = await load(
        viewerOf(request).workspaceId,
        request.params.id,
        request.params.handoffId,
      );
      if (!found) return notFound(request, reply);
      const name = `${slug(found.snapshot.project.title)}-handoff-v${found.version}`;
      const files = buildHandoff(found.snapshot);
      reply.header('cache-control', 'no-store');
      if (request.query.format === 'json') {
        reply.header('content-disposition', `attachment; filename="${name}.json"`);
        const { snapshot, ...summary } = found;
        return { ...summary, snapshot, files };
      }
      const zip = zipSync(
        Object.fromEntries(files.map((f) => [`${name}/${f.path}`, strToU8(f.content)])),
        { level: 6 },
      );
      return reply
        .header('content-type', 'application/zip')
        .header('content-disposition', `attachment; filename="${name}.zip"`)
        .send(Buffer.from(zip));
    },
  );
}
