import { buildBlueprint, checkGrounding, type Preferred } from '@omniop/blueprint';
import type { BlueprintView } from '@omniop/contracts';
import type { Database } from '@omniop/db';
import { decompose } from '@omniop/intelligence';
import { type Candidate, candidateModels, latestRates, meets, type Rates } from '@omniop/registry';
import type { FastifyBaseLogger } from 'fastify';
import type { Quotas } from '../plans/quotas';
import type { ProjectRecord } from '../projects/store';
import { budgetFit, budgetOf } from './budget';
import { latestGeneration, type StoredGeneration, saveGeneration } from './store';

/**
 * A saved generation as the page and chat show it. The budget is compared with today's rate and
 * the current brief, not stored, so a new rate or an edited budget shows without redesigning.
 */
export function blueprintView(
  stored: StoredGeneration,
  project: Pick<ProjectRecord, 'version' | 'brief'>,
  rates: Rates | null,
): BlueprintView {
  const budget = budgetOf(project.brief, rates);
  return {
    generation: stored.generation,
    briefVersion: stored.briefVersion,
    briefChanged: stored.briefVersion !== project.version,
    createdAt: stored.createdAt.toISOString(),
    assumptions: stored.assumptions,
    ...(budget ? { budget } : {}),
    options: stored.options.map((option) =>
      budget ? { ...option, budgetFit: budgetFit(option, budget.usd) } : option,
    ),
  };
}

const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

/** The project's ProofLab choice as the plan builder takes it: the model and what it scored. */
export function preferredOf(project: Pick<ProjectRecord, 'preferredModel'>): Preferred | null {
  const p = project.preferredModel;
  if (!p) return null;
  return {
    providerId: p.providerId,
    modelKey: p.modelKey,
    evidence: `${p.passed} of ${p.total} correct on your examples, ${day.format(new Date(p.testedAt))}`,
  };
}

export type DesignResult =
  | { ok: true; view: BlueprintView }
  | { ok: false; code: 'not_confirmed' | 'quota_reached' | 'does_not_fit'; message: string };

/** Which of these models the project's plan could use, by the same rules that design it. */
export function usableIn<T extends Candidate>(
  project: Pick<ProjectRecord, 'brief'>,
  models: T[],
  now: Date,
): T[] {
  const components = decompose(project.brief);
  return models.filter((m) =>
    buildBlueprint({
      brief: project.brief,
      components,
      candidates: (needs) => (meets(m, needs) ? [m] : []),
      now,
      preferred: { providerId: m.providerId, modelKey: m.modelKey, evidence: '' },
    }).options.some((o) => o.profiles.includes('tested')),
  );
}

/**
 * Designs architecture options for a confirmed project from registry facts (no model call) and
 * saves them as the next generation. The project page and the chat both design through here.
 */
export async function designOptions(
  deps: {
    db: Database;
    now: () => Date;
    quotas: Quotas;
    log?: FastifyBaseLogger;
    /** Refuse, saving nothing, when no part of the plan can use the chosen model. */
    mustUsePreferred?: boolean;
  },
  viewer: { workspaceId: string; userId: string },
  project: ProjectRecord,
): Promise<DesignResult> {
  if (project.status !== 'confirmed') {
    return {
      ok: false,
      code: 'not_confirmed',
      message: 'Confirm the requirements before designing options.',
    };
  }
  const quota = await deps.quotas.check('designsPerDay', viewer.workspaceId);
  if (quota) return { ok: false, code: 'quota_reached', message: quota.message };
  const now = deps.now();
  const pool = await candidateModels(deps.db, {}, now);
  const blueprint = buildBlueprint({
    brief: project.brief,
    components: decompose(project.brief),
    candidates: (needs) => pool.filter((c) => meets(c, needs)),
    now,
    preferred: preferredOf(project),
  });
  // Choosing a model must change the plan, or say why it did not (KI-124).
  if (deps.mustUsePreferred && !blueprint.options.some((o) => o.profiles.includes('tested'))) {
    return {
      ok: false,
      code: 'does_not_fit',
      message:
        'The catalogue does not confirm that this model can do everything your plan needs, so your plan was not changed.',
    };
  }
  // Every price in an explanation must be the registry's; an option that fails is not saved.
  const grounded = blueprint.options.filter((option) =>
    option.choices.every(
      (c) =>
        checkGrounding(c.why, c.model ? [c.model.inputPerM, c.model.outputPerM] : []).length === 0,
    ),
  );
  if (grounded.length !== blueprint.options.length) {
    deps.log?.error(
      { dropped: blueprint.options.length - grounded.length },
      'ungrounded options dropped',
    );
  }
  if (grounded.length === 0) throw new Error('no grounded architecture option');
  await saveGeneration(deps.db, viewer.workspaceId, project.id, viewer.userId, project.version, {
    ...blueprint,
    options: grounded,
  });
  const stored = await latestGeneration(deps.db, viewer.workspaceId, project.id);
  if (!stored) throw new Error('saved generation not found');
  return { ok: true, view: blueprintView(stored, project, await latestRates(deps.db)) };
}
