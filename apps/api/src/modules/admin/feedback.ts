import { type Database, feedbackNotes, users } from '@omniop/db';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';

const NewFeedback = z.object({
  message: z.string().trim().min(1).max(4000),
  /** The page it was sent from: a path on this site, never a full URL. */
  page: z
    .string()
    .trim()
    .max(200)
    .regex(/^\/[^\s]*$/)
    .optional(),
});

/** People send feedback from any page; admins read it and mark it handled. Never logged. */
export function registerFeedbackRoutes(app: App, deps: { db: Database; now: () => Date }): void {
  const { requireViewer, requireAdmin, requireSameOrigin } = app.guards;

  app.post(
    '/v1/feedback',
    { preHandler: [requireSameOrigin, requireViewer], schema: { body: NewFeedback } },
    async (request, reply) => {
      await deps.db.insert(feedbackNotes).values({
        userId: viewerOf(request).userId,
        message: request.body.message,
        page: request.body.page ?? null,
        createdAt: deps.now(),
      });
      return reply.code(201).send({ received: true });
    },
  );

  app.get('/v1/admin/feedback', { preHandler: [requireViewer, requireAdmin] }, async () => {
    const rows = await deps.db
      .select({
        id: feedbackNotes.id,
        email: users.email,
        message: feedbackNotes.message,
        page: feedbackNotes.page,
        createdAt: feedbackNotes.createdAt,
        handledAt: feedbackNotes.handledAt,
      })
      .from(feedbackNotes)
      .innerJoin(users, eq(users.id, feedbackNotes.userId))
      .orderBy(desc(feedbackNotes.createdAt))
      .limit(200);
    return {
      feedback: rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
        handledAt: r.handledAt?.toISOString() ?? null,
      })),
    };
  });

  app.post(
    '/v1/admin/feedback/:id/handled',
    {
      preHandler: [requireSameOrigin, requireViewer, requireAdmin],
      schema: { params: z.object({ id: z.uuid() }) },
    },
    async (request, reply) => {
      const updated = await deps.db
        .update(feedbackNotes)
        .set({ handledAt: deps.now() })
        .where(and(eq(feedbackNotes.id, request.params.id), isNull(feedbackNotes.handledAt)))
        .returning({ id: feedbackNotes.id });
      return updated.length > 0
        ? { handled: true }
        : reply.code(404).send(errorBody('not_found', 'Not found.', request.id));
    },
  );
}
