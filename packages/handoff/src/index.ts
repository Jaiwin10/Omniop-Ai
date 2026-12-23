import type { HandoffFile, HandoffSnapshot } from '@omniop/contracts';
import * as d from './documents';
import { limits } from './limits';

export { toDecide } from './documents';

const DOCUMENTS: [string, string, (s: HandoffSnapshot) => string][] = [
  ['README.md', 'Read me', d.readme],
  ['DECISION_RECEIPT.md', 'Decision Receipt', d.receipt],
  ['PROJECT_REQUIREMENTS.md', 'Project requirements', d.requirements],
  ['ARCHITECTURE.md', 'Architecture', d.architecture],
  ['SYSTEM_DIAGRAM.md', 'System diagram', d.diagram],
  ['TECH_STACK.md', 'Tech stack', d.stack],
  ['IMPLEMENTATION_PLAN.md', 'Implementation plan', d.plan],
  ['API_INVENTORY.md', 'API inventory', d.api],
  ['DATABASE_DESIGN.md', 'Database design', d.database],
  ['COST_ASSUMPTIONS.md', 'Cost assumptions', d.costs],
  ['COST_LIMITS.md', 'Cost limits', limits],
  ['TESTING_STRATEGY.md', 'Testing strategy', d.testing],
  ['CLAUDE.md', 'Claude Code instructions', d.claude],
  ['AGENTS.md', 'Codex and other agents', d.agents],
  ['.cursor/rules/omniop.mdc', 'Cursor rules', d.cursor],
  ['omniop-decision.json', 'Decision data (JSON)', (s) => `${JSON.stringify(s, null, 2)}\n`],
];

export const HANDOFF_FILES = DOCUMENTS.map(([path]) => path);

/** The whole package, deterministically, from a frozen snapshot (no clock, no model, no network). */
export function buildHandoff(snapshot: HandoffSnapshot): HandoffFile[] {
  // Only a stress-tested project has limits; packages approved before that stay as they were.
  return DOCUMENTS.filter(([path]) => path !== 'COST_LIMITS.md' || snapshot.stress).map(
    ([path, title, render]) => ({ path, title, content: render(snapshot) }),
  );
}
