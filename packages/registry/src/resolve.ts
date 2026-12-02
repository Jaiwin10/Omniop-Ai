import { valuesDisagree } from './disputes';
import type { Field } from './fields';

export const STALE_AFTER_DAYS = 7;
const DAY_MS = 86_400_000;

/** The latest observation of one source for one field of one offering. */
export type ObservationView = {
  sourceId: string;
  value: string;
  firstSeenAt: Date;
  lastConfirmedAt: Date;
  verified: boolean;
};

export type ResolvedValue = {
  value: string | null;
  status: 'verified' | 'agreed' | 'single-source' | 'disputed' | 'unknown';
  sources: { sourceId: string; value: string; firstSeenAt: string; lastConfirmedAt: string }[];
  stale: boolean;
};

/**
 * What Omniop can honestly say about one field. A verified value (an admin checked an official
 * page) wins until a catalog source changes after it; sources that disagree are shown as disputed,
 * never averaged or silently picked.
 */
export function resolveValue(
  field: Field,
  observations: readonly ObservationView[],
  now: Date,
): ResolvedValue {
  const sources = observations.map((o) => ({
    sourceId: o.sourceId,
    value: o.value,
    firstSeenAt: o.firstSeenAt.toISOString(),
    lastConfirmedAt: o.lastConfirmedAt.toISOString(),
  }));
  if (observations.length === 0) return { value: null, status: 'unknown', sources, stale: false };

  const newestConfirmation = Math.max(...observations.map((o) => o.lastConfirmedAt.getTime()));
  const stale = now.getTime() - newestConfirmation > STALE_AFTER_DAYS * DAY_MS;
  const catalog = observations.filter((o) => !o.verified);
  const check = [...observations]
    .filter((o) => o.verified)
    .sort((a, b) => b.firstSeenAt.getTime() - a.firstSeenAt.getTime())[0];

  if (check) {
    const changedSince = catalog.filter((o) => o.firstSeenAt > check.firstSeenAt);
    const conflict = changedSince.some((o) =>
      valuesDisagree(field, [
        { sourceId: 'admin', value: check.value },
        { sourceId: o.sourceId, value: o.value },
      ]),
    );
    return conflict
      ? { value: null, status: 'disputed', sources, stale }
      : { value: check.value, status: 'verified', sources, stale };
  }
  if (catalog.length === 1) {
    return { value: catalog[0]?.value ?? null, status: 'single-source', sources, stale };
  }
  if (valuesDisagree(field, catalog)) return { value: null, status: 'disputed', sources, stale };
  const latest = [...catalog].sort(
    (a, b) => b.lastConfirmedAt.getTime() - a.lastConfirmedAt.getTime(),
  )[0];
  return { value: latest?.value ?? null, status: 'agreed', sources, stale };
}
