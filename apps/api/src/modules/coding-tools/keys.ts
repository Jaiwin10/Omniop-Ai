import { createHash, randomBytes } from 'node:crypto';
import { ACCESS_KEYS_MAX, type AccessKeySummary } from '@omniop/contracts';
import { accessKeys, type Database } from '@omniop/db';
import { and, asc, count, eq, isNull } from 'drizzle-orm';
import { isSuspended } from '../auth/auth';

/**
 * Personal access keys for coding tools. A key is 32 random bytes; only its SHA-256 hash is
 * stored (a fast hash is right for random keys, unlike passwords), so a database leak exposes
 * no usable key. The full key is returned once, when it is made.
 */
const PREFIX = 'omk_';
const HINT_LENGTH = PREFIX.length + 4;
/** Last-used dates are recorded at most this often, so busy tools don't write on every call. */
const TOUCH_EVERY_MS = 60_000;

export const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

const summaryOf = (row: typeof accessKeys.$inferSelect): AccessKeySummary => ({
  id: row.id,
  name: row.name,
  hint: row.hint,
  createdAt: row.createdAt.toISOString(),
  lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
});

export async function listAccessKeys(db: Database, userId: string): Promise<AccessKeySummary[]> {
  const rows = await db
    .select()
    .from(accessKeys)
    .where(and(eq(accessKeys.userId, userId), isNull(accessKeys.revokedAt)))
    .orderBy(asc(accessKeys.createdAt));
  return rows.map(summaryOf);
}

export async function createAccessKey(
  db: Database,
  userId: string,
  name: string,
): Promise<{ key: string; accessKey: AccessKeySummary } | 'too_many'> {
  const [active] = await db
    .select({ n: count() })
    .from(accessKeys)
    .where(and(eq(accessKeys.userId, userId), isNull(accessKeys.revokedAt)));
  if ((active?.n ?? 0) >= ACCESS_KEYS_MAX) return 'too_many';
  const key = PREFIX + randomBytes(32).toString('base64url');
  const [row] = await db
    .insert(accessKeys)
    .values({ userId, name, hint: key.slice(0, HINT_LENGTH), keyHash: hashKey(key) })
    .returning();
  if (!row) throw new Error('access key was not saved');
  return { key, accessKey: summaryOf(row) };
}

/** Revokes one of the person's own keys; false when there is no such active key. */
export async function revokeAccessKey(
  db: Database,
  userId: string,
  id: string,
  now: Date,
): Promise<boolean> {
  const revoked = await db
    .update(accessKeys)
    .set({ revokedAt: now })
    .where(and(eq(accessKeys.id, id), eq(accessKeys.userId, userId), isNull(accessKeys.revokedAt)))
    .returning({ id: accessKeys.id });
  return revoked.length > 0;
}

/** The person a key belongs to, or null for an unknown, revoked or suspended person's key. */
export async function authenticateKey(
  db: Database,
  key: string,
  now: Date,
): Promise<{ userId: string; keyId: string } | null> {
  if (!key.startsWith(PREFIX)) return null;
  const [row] = await db
    .select()
    .from(accessKeys)
    .where(and(eq(accessKeys.keyHash, hashKey(key)), isNull(accessKeys.revokedAt)));
  if (!row || (await isSuspended(db, row.userId))) return null;
  if (!row.lastUsedAt || now.getTime() - row.lastUsedAt.getTime() >= TOUCH_EVERY_MS) {
    await db.update(accessKeys).set({ lastUsedAt: now }).where(eq(accessKeys.id, row.id));
  }
  return { userId: row.userId, keyId: row.id };
}

/** The key in an `Authorization: Bearer …` header, if any. */
export function bearerKey(header: string | undefined): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(header ?? '');
  return match?.[1] ?? null;
}
