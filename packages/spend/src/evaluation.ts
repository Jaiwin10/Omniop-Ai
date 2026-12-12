import { createDatabase } from '@omniop/db';
import { createSpendGuard } from './guard';

/**
 * The spend guard for Omniop's own live checks and evaluation sets (KI-45), on the database named
 * by DATABASE_URL (which needs the registry ingested, for prices). They count toward the same
 * monthly cap as the app (AI_MONTHLY_HARD_LIMIT_USD, default 10) and are limited per day
 * (AI_EVALUATION_DAILY calls, default 200); the ledger records them as workflow `evaluation`.
 */
export function openEvaluationGuard(env: Record<string, string | undefined> = process.env) {
  const url = env.DATABASE_URL;
  if (!url) throw new Error('Live evaluations need DATABASE_URL, so their spend is recorded.');
  const database = createDatabase(url, { max: 2 });
  const guard = createSpendGuard({
    db: database.db,
    limits: {
      monthlyUsd: env.AI_MONTHLY_HARD_LIMIT_USD || '10',
      userDailyUsd: '0',
      dailyCalls: { evaluation: Number(env.AI_EVALUATION_DAILY || 200) },
    },
    now: () => new Date(),
  });
  return { guard, close: () => database.close() };
}
