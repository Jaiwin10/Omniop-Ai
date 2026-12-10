import { type Database, providerKeys } from '@omniop/db';
import { type ByokProvider, isByokProvider, type ModelProvider } from '@omniop/providers';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import { createVault, type Sealed, type Vault } from '../vault/vault';

export type ByokFactory = (providerId: ByokProvider, apiKey: string) => ModelProvider;

/** Binds a sealed key to its workspace and provider, so a copied row opens nowhere else. */
export const keyContext = (workspaceId: string, providerId: string) =>
  `${workspaceId}:${providerId}`;
const context = keyContext;

const PROVIDER_LABELS: Record<ByokProvider, string> = {
  google: 'Google Gemini key',
  anthropic: 'Anthropic key',
  openai: 'OpenAI key',
};

export function vaultFrom(
  keyEncryptionKey: string | undefined,
  previous: string[] = [],
): Vault | null {
  return keyEncryptionKey ? createVault(keyEncryptionKey, previous) : null;
}

/** The workspace's key for a provider, opened for one run. Callers never log or return it. */
export async function openKey(
  db: Database,
  vault: Vault,
  workspaceId: string,
  providerId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ sealed: providerKeys.sealed })
    .from(providerKeys)
    .where(and(eq(providerKeys.workspaceId, workspaceId), eq(providerKeys.providerId, providerId)));
  return row ? vault.open(row.sealed as Sealed, context(workspaceId, providerId)) : null;
}

export async function touchKey(db: Database, workspaceId: string, providerId: string, at: Date) {
  await db
    .update(providerKeys)
    .set({ lastUsedAt: at })
    .where(and(eq(providerKeys.workspaceId, workspaceId), eq(providerKeys.providerId, providerId)));
}

export async function listKeys(db: Database, workspaceId: string) {
  return db
    .select({
      providerId: providerKeys.providerId,
      label: providerKeys.label,
      createdAt: providerKeys.createdAt,
      lastUsedAt: providerKeys.lastUsedAt,
    })
    .from(providerKeys)
    .where(eq(providerKeys.workspaceId, workspaceId))
    .orderBy(asc(providerKeys.providerId));
}

const Provider = z.object({ providerId: z.string() });
/** The request body is never logged (Fastify logs no bodies; errors below never echo it). */
const NewKey = z.object({
  apiKey: z.string().trim().min(8).max(500),
  label: z.string().trim().min(1).max(60).optional(),
});

/** People's own provider keys for ProofLab: checked, sealed, listed without the secret. */
export function registerKeyRoutes(
  app: App,
  deps: { db: Database; vault: Vault | null; byok: ByokFactory; now: () => Date },
): void {
  const { requireViewer, requireSameOrigin } = app.guards;

  app.get('/v1/prooflab/keys', { preHandler: requireViewer }, async (request) => {
    const keys = await listKeys(deps.db, viewerOf(request).workspaceId);
    return {
      keys: keys.map((k) => ({
        ...k,
        createdAt: k.createdAt.toISOString(),
        lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
      })),
      canAdd: deps.vault !== null,
    };
  });

  app.put(
    '/v1/prooflab/keys/:providerId',
    { preHandler: [requireSameOrigin, requireViewer], schema: { params: Provider, body: NewKey } },
    async (request, reply) => {
      const { providerId } = request.params;
      if (!isByokProvider(providerId)) {
        return reply
          .code(400)
          .send(
            errorBody('unsupported_provider', 'Omniop cannot run this provider yet.', request.id),
          );
      }
      if (!deps.vault) {
        return reply
          .code(503)
          .send(
            errorBody(
              'keys_unavailable',
              'Adding keys is not set up on this server yet.',
              request.id,
            ),
          );
      }
      // A free check: listing models with the key. Nothing is generated or billed.
      const accepted = await deps.byok(providerId, request.body.apiKey).health();
      if (!accepted) {
        return reply
          .code(400)
          .send(errorBody('key_rejected', 'The provider did not accept this key.', request.id));
      }
      const viewer = viewerOf(request);
      const sealed = deps.vault.seal(request.body.apiKey, context(viewer.workspaceId, providerId));
      const label = request.body.label ?? PROVIDER_LABELS[providerId];
      await deps.db
        .insert(providerKeys)
        .values({
          workspaceId: viewer.workspaceId,
          providerId,
          label,
          sealed,
          createdBy: viewer.userId,
        })
        .onConflictDoUpdate({
          target: [providerKeys.workspaceId, providerKeys.providerId],
          set: { label, sealed, createdBy: viewer.userId, createdAt: deps.now(), lastUsedAt: null },
        });
      return { providerId, label };
    },
  );

  app.delete(
    '/v1/prooflab/keys/:providerId',
    { preHandler: [requireSameOrigin, requireViewer], schema: { params: Provider } },
    async (request, reply) => {
      await deps.db
        .delete(providerKeys)
        .where(
          and(
            eq(providerKeys.workspaceId, viewerOf(request).workspaceId),
            eq(providerKeys.providerId, request.params.providerId),
          ),
        );
      return reply.code(204).send();
    },
  );
}
