/** How old the catalog may get before `refresh.ts` fetches it again (hosting without a worker). */
export const CATALOG_MAX_AGE_HOURS = 20;

export function catalogIsStale(lastSucceededAt: Date | null, now: Date): boolean {
  if (!lastSucceededAt) return true;
  return now.getTime() - lastSucceededAt.getTime() > CATALOG_MAX_AGE_HOURS * 3_600_000;
}
