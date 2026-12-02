import type { Field } from './fields';

export type IncomingValue = { offeringKey: string; field: Field; value: string };
/** The source's latest observation per `offeringKey|field`. */
export type CurrentValues = Map<string, { id: string; value: string }>;

export const valueKey = (offeringKey: string, field: string) => `${offeringKey}|${field}`;

/**
 * What a run changes for one source: new or changed values become new observations (history is
 * kept), unchanged ones are only confirmed. Values the source stopped mentioning are left alone.
 */
export function diffObservations(
  current: CurrentValues,
  incoming: readonly IncomingValue[],
): { inserts: IncomingValue[]; confirms: string[] } {
  const inserts: IncomingValue[] = [];
  const confirms: string[] = [];
  for (const item of incoming) {
    const existing = current.get(valueKey(item.offeringKey, item.field));
    if (existing && existing.value === item.value) confirms.push(existing.id);
    else inserts.push(item);
  }
  return { inserts, confirms };
}
