/** How old the catalog may get before a refresh on start-up (free hosting has no always-on worker). */
export const CATALOG_MAX_AGE_HOURS = 20;

export function catalogIsStale(lastSucceededAt: Date | null, now: Date): boolean {
  if (!lastSucceededAt) return true;
  return now.getTime() - lastSucceededAt.getTime() > CATALOG_MAX_AGE_HOURS * 3_600_000;
}
