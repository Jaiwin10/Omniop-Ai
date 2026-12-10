import { EnvValidationError, loadServerEnv } from '@omniop/config';
import { createDatabase } from '@omniop/db';
import { rewrapStoredKeys } from './modules/vault/rewrap';
import { createVault } from './modules/vault/vault';

/**
 * After rotating KEY_ENCRYPTION_KEY (new key set, old one moved to KEY_ENCRYPTION_KEY_PREVIOUS),
 * re-wraps every stored provider key under the new key. Prints counts only. Run it until it says
 * nothing is left on a retired key, then remove KEY_ENCRYPTION_KEY_PREVIOUS.
 *   pnpm vault:rewrap            (development)      node dist/rewrap-keys.js   (production image)
 */
async function main(): Promise<number> {
  let env: ReturnType<typeof loadServerEnv>;
  try {
    env = loadServerEnv(process.env, { requireKeyEncryptionKey: true });
  } catch (error) {
    if (error instanceof EnvValidationError) {
      console.error(error.message);
      return 1;
    }
    throw error;
  }
  if (!env.keyEncryptionKey) {
    console.error('KEY_ENCRYPTION_KEY is not set, so there is nothing to re-wrap with.');
    return 1;
  }
  const database = createDatabase(env.databaseUrl, { max: 2 });
  try {
    const vault = createVault(env.keyEncryptionKey, env.keyEncryptionKeysPrevious);
    const report = await rewrapStoredKeys(database.db, vault);
    console.log(
      `Checked ${report.checked} stored keys: ${report.rewrapped} moved to the current key, ` +
        `${report.alreadyCurrent} already on it, ${report.failed} could not be opened.`,
    );
    if (report.failed > 0) {
      console.error(
        'Some keys open with none of the configured keys. Keep KEY_ENCRYPTION_KEY_PREVIOUS and ' +
          'check it lists every retired key; keys that never open must be added again by their owners.',
      );
      return 1;
    }
    console.log(
      'Every stored key uses the current key; KEY_ENCRYPTION_KEY_PREVIOUS can be removed.',
    );
    return 0;
  } finally {
    await database.close();
  }
}

process.exitCode = await main();
