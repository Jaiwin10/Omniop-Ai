import type { Change, ModelFacts } from '@omniop/contracts';
import { toNano } from '@omniop/spend/money';

const RETIRING_DAYS = 90;
const same = (a: string, b: string) => toNano(a) === toNano(b);

/**
 * What changed for the models a watched option uses, comparing the facts saved when watching
 * began with the catalog now. Models the option does not use are never passed in.
 */
export function detectChanges(
  baseline: readonly ModelFacts[],
  current: ReadonlyMap<string, ModelFacts>,
  now: Date,
): Change[] {
  const today = now.toISOString().slice(0, 10);
  const soon = new Date(now.getTime() + RETIRING_DAYS * 86_400_000).toISOString().slice(0, 10);
  const changes: Change[] = [];
  for (const before of baseline) {
    const after = current.get(before.offeringId);
    const base = { offeringId: before.offeringId, displayName: before.displayName };
    if (!after?.present) {
      changes.push({ ...base, key: `${before.offeringId}:removed`, kind: 'removed' });
      continue;
    }
    const retireDate = after.retirementDate;
    if (after.deprecated || (retireDate !== null && retireDate <= today)) {
      changes.push({
        ...base,
        key: `${before.offeringId}:retired:${retireDate ?? ''}`,
        kind: 'retired',
        after: retireDate,
      });
    } else if (retireDate !== null && retireDate <= soon) {
      changes.push({
        ...base,
        key: `${before.offeringId}:retiring:${retireDate}`,
        kind: 'retiring',
        after: retireDate,
      });
    }
    for (const field of ['input', 'output'] as const) {
      const was = field === 'input' ? before.inputPerM : before.outputPerM;
      const now_ = field === 'input' ? after.inputPerM : after.outputPerM;
      if (now_ === null) {
        if (was !== null) {
          changes.push({
            ...base,
            key: `${before.offeringId}:${field}:unconfirmed`,
            kind: 'price_unconfirmed',
            field,
            before: was,
            after: null,
          });
        }
        continue;
      }
      if (was === null || same(was, now_)) continue;
      const kind = toNano(now_) > toNano(was) ? 'price_up' : 'price_down';
      changes.push({
        ...base,
        key: `${before.offeringId}:${field}:${toNano(now_)}`,
        kind,
        field,
        before: was,
        after: now_,
      });
    }
  }
  return changes;
}
