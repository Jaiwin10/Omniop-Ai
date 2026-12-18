import { buildBlueprint } from '@omniop/blueprint';
import type { Choice, ModelFacts, WatchAlert, WatchView } from '@omniop/contracts';
import type { Database } from '@omniop/db';
import { decompose } from '@omniop/intelligence';
import { candidateModels, factsFor, meets } from '@omniop/registry';
import {
  checkWatches,
  costImpact,
  keepWatch,
  type StoredWatch,
  startWatch,
  stopWatch,
  watchFor,
} from '@omniop/watch';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import { preferredOf } from '../blueprint/design';
import { getProject } from '../projects/store';

const Id = z.object({ id: z.uuid() });
const NOT_WORKING = new Set(['retired', 'removed']);

/** The option's choices priced at the watch's baseline (what was kept), not at design time. */
function atBaseline(choices: Choice[], baseline: ModelFacts[]): Choice[] {
  return choices.map((c) => {
    const facts = c.model ? baseline.find((b) => b.offeringId === c.model?.offeringId) : undefined;
    if (!c.model || !facts?.inputPerM || !facts.outputPerM) return c;
    return {
      ...c,
      model: { ...c.model, inputPerM: facts.inputPerM, outputPerM: facts.outputPerM },
    };
  });
}

/** The page's view: impact at today's prices, and per alert what it touches and today's pick. */
async function view(
  db: Database,
  watch: StoredWatch,
  project: NonNullable<Awaited<ReturnType<typeof getProject>>>,
  now: Date,
): Promise<WatchView> {
  const current = await factsFor(
    db,
    watch.baseline.map((b) => b.offeringId),
  );
  const choices = atBaseline(watch.option.choices, watch.baseline);
  // What the same rule picks today, from the stored brief and today's catalog (no model call).
  const pool = await candidateModels(db, {}, now);
  const today = buildBlueprint({
    brief: project.brief,
    components: decompose(project.brief),
    candidates: (needs) => pool.filter((c) => meets(c, needs)),
    now,
    preferred: preferredOf(project),
  });
  const rule = watch.option.profiles[0];
  const sameRule = today.options.find((o) => rule && o.profiles.includes(rule));
  const alerts: WatchAlert[] = watch.alerts.map((a) => {
    const touched = choices.filter((c) => c.model?.offeringId === a.change.offeringId);
    const pick = touched[0]
      ? sameRule?.choices.find((c) => c.componentId === touched[0]?.componentId)
      : undefined;
    return {
      id: a.id,
      change: a.change,
      components: touched.map((c) => c.componentName),
      stillWorks: !NOT_WORKING.has(a.change.kind),
      todayPick: pick?.model
        ? {
            displayName: pick.model.displayName,
            providerId: pick.model.providerId,
            modelKey: pick.model.modelKey,
            monthlyUsd: pick.monthlyUsd,
          }
        : null,
      createdAt: a.createdAt.toISOString(),
      resolvedAt: a.resolvedAt?.toISOString() ?? null,
    };
  });
  return {
    architectureId: watch.architectureId,
    optionTitle: watch.option.title,
    watchedAt: watch.watchedAt.toISOString(),
    checkedAt: watch.checkedAt?.toISOString() ?? null,
    impact: costImpact(choices, current),
    alerts,
  };
}

/** Stack Watch for a project: watch one option, check it, keep new prices, or stop. */
export function registerWatchRoutes(app: App, deps: { db: Database; now: () => Date }): void {
  const { requireViewer, requireSameOrigin } = app.guards;
  const notFound = (request: FastifyRequest, reply: FastifyReply) =>
    reply.code(404).send(errorBody('not_found', 'Not found.', request.id));

  async function respond(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const { workspaceId } = viewerOf(request);
    const project = await getProject(deps.db, workspaceId, request.params.id);
    if (!project) return notFound(request, reply);
    const watch = await watchFor(deps.db, workspaceId, project.id);
    return watch ? view(deps.db, watch, project, deps.now()) : notFound(request, reply);
  }

  app.get('/v1/projects/:id/watch', { preHandler: requireViewer, schema: { params: Id } }, respond);

  app.put(
    '/v1/projects/:id/watch',
    {
      preHandler: [requireSameOrigin, requireViewer],
      schema: { params: Id, body: z.object({ architectureId: z.uuid() }) },
    },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const project = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!project) return notFound(request, reply);
      const id = await startWatch(
        deps.db,
        viewer.workspaceId,
        project.id,
        request.body.architectureId,
        viewer.userId,
        deps.now(),
      );
      return id ? respond(request, reply) : notFound(request, reply);
    },
  );

  app.post(
    '/v1/projects/:id/watch/check',
    { preHandler: [requireSameOrigin, requireViewer], schema: { params: Id } },
    async (request, reply) => {
      const { workspaceId } = viewerOf(request);
      const project = await getProject(deps.db, workspaceId, request.params.id);
      if (!project) return notFound(request, reply);
      await checkWatches(deps.db, deps.now(), { workspaceId, projectId: project.id });
      return respond(request, reply);
    },
  );

  app.post(
    '/v1/projects/:id/watch/keep',
    { preHandler: [requireSameOrigin, requireViewer], schema: { params: Id } },
    async (request, reply) => {
      const { workspaceId } = viewerOf(request);
      const project = await getProject(deps.db, workspaceId, request.params.id);
      if (!project) return notFound(request, reply);
      await keepWatch(deps.db, workspaceId, project.id, deps.now());
      return respond(request, reply);
    },
  );

  app.delete(
    '/v1/projects/:id/watch',
    { preHandler: [requireSameOrigin, requireViewer], schema: { params: Id } },
    async (request, reply) => {
      const { workspaceId } = viewerOf(request);
      const project = await getProject(deps.db, workspaceId, request.params.id);
      if (!project) return notFound(request, reply);
      await stopWatch(deps.db, workspaceId, project.id);
      return reply.code(204).send();
    },
  );
}
