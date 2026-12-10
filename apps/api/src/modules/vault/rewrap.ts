import { type Database, providerKeys } from '@omniop/db';
import { eq } from 'drizzle-orm';
import { keyContext } from '../prooflab/keys';
import type { Sealed, Vault } from './vault';

/** Counts only: never a key, a secret or anything that identifies a person. */
export type RewrapReport = {
  checked: number;
  rewrapped: number;
  alreadyCurrent: number;
  /** Keys no configured master key opens; they stay as they are and people add them again. */
  failed: number;
};

/**
 * Re-wraps every stored provider key under the vault's current master key (KI-54, ADR-044).
 * Only the wrapped data key changes; each row is updated on its own, so the command can be
 * stopped and run again safely.
 */
export async function rewrapStoredKeys(db: Database, vault: Vault): Promise<RewrapReport> {
  const rows = await db
    .select({
      id: providerKeys.id,
      workspaceId: providerKeys.workspaceId,
      providerId: providerKeys.providerId,
      sealed: providerKeys.sealed,
    })
    .from(providerKeys);
  const report: RewrapReport = { checked: rows.length, rewrapped: 0, alreadyCurrent: 0, failed: 0 };
  for (const row of rows) {
    const sealed = row.sealed as Sealed;
    if (!vault.needsRewrap(sealed)) {
      report.alreadyCurrent += 1;
      continue;
    }
    try {
      const rewrapped = vault.rewrap(sealed, keyContext(row.workspaceId, row.providerId));
      await db.update(providerKeys).set({ sealed: rewrapped }).where(eq(providerKeys.id, row.id));
      report.rewrapped += 1;
    } catch {
      report.failed += 1;
    }
  }
  return report;
}
