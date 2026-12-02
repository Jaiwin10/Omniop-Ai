import type { PrivacySettings } from '@omniop/contracts';
import { consentEvents, type Database, privacySettings } from '@omniop/db';
import { eq } from 'drizzle-orm';

/** Current choices; a person without a row has the defaults (learning from usage off). */
export async function getPrivacy(db: Database, userId: string): Promise<PrivacySettings> {
  const [row] = await db
    .select({ usageLearning: privacySettings.usageLearning })
    .from(privacySettings)
    .where(eq(privacySettings.userId, userId))
    .limit(1);
  return { usageLearning: row?.usageLearning ?? false };
}

/** Saves the choice and appends a consent event, only when it actually changes. */
export async function setUsageLearning(
  db: Database,
  userId: string,
  granted: boolean,
  now: Date,
): Promise<PrivacySettings> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ usageLearning: privacySettings.usageLearning })
      .from(privacySettings)
      .where(eq(privacySettings.userId, userId))
      .for('update');
    if ((current?.usageLearning ?? false) === granted) return { usageLearning: granted };
    await tx
      .insert(privacySettings)
      .values({ userId, usageLearning: granted, updatedAt: now })
      .onConflictDoUpdate({
        target: privacySettings.userId,
        set: { usageLearning: granted, updatedAt: now },
      });
    await tx
      .insert(consentEvents)
      .values({ userId, kind: 'usage_learning', granted, createdAt: now });
    return { usageLearning: granted };
  });
}
