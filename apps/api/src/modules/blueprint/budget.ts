import type { BlueprintOption, BudgetFit, BudgetView, ProjectBrief } from '@omniop/contracts';
import { budgetInUsd, type Rates } from '@omniop/registry';

/**
 * The person's own budget (stated, answered or edited, never assumed) in USD through the newest
 * official rate. Undefined when there is none, so the page and chat say nothing about fit.
 */
export function budgetOf(brief: ProjectBrief, rates: Rates | null): BudgetView | undefined {
  const fact = brief.budget;
  if (!fact || fact.origin === 'assumed') return undefined;
  return budgetInUsd(fact.value, rates) ?? undefined;
}

/** Compares an option's cost range with the budget in USD. */
export function budgetFit(option: Pick<BlueprintOption, 'rangeUsd'>, budgetUsd: string): BudgetFit {
  const budget = Number(budgetUsd);
  if (Number(option.rangeUsd.high) <= budget) return 'within';
  if (Number(option.rangeUsd.low) > budget) return 'over';
  return 'may_exceed';
}
