import type { ProjectBrief } from '@omniop/contracts';

type Fact = { value: unknown; origin: string; quote?: string };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const edited = (value: unknown) => ({ value, origin: 'edited' });
const SINGLE = [
  'productType',
  'monthlyUsers',
  'requestsPerUserPerMonth',
  'budget',
  'languages',
  'sensitiveData',
  'dataResidency',
  'latency',
] as const;

/**
 * The brief after a person's edit: unchanged facts keep their origin and quote; changed or new
 * facts become `edited` (a client can never claim a fact was stated). Skipped questions carry over.
 */
export function markEdits(previous: ProjectBrief, next: ProjectBrief): ProjectBrief {
  const result: ProjectBrief = {
    summary: next.summary,
    capabilities: next.capabilities.map((capability) => {
      const kept = previous.capabilities.find((c) => c.id === capability.id);
      return kept ?? { id: capability.id, origin: 'edited' };
    }),
    integrations: next.integrations.map((fact) => {
      const kept = previous.integrations.find((f) => same(f.value, fact.value));
      return kept ?? (edited(fact.value) as never);
    }),
    constraints: next.constraints.map((fact) => {
      const kept = previous.constraints.find((f) => same(f.value, fact.value));
      return kept ?? (edited(fact.value) as never);
    }),
    skippedQuestions: previous.skippedQuestions,
  };
  const target = result as Record<string, unknown>;
  for (const key of SINGLE) {
    const now = next[key] as Fact | undefined;
    if (now === undefined) continue;
    const was = previous[key] as Fact | undefined;
    target[key] = was && same(was.value, now.value) ? was : edited(now.value);
  }
  return result;
}
