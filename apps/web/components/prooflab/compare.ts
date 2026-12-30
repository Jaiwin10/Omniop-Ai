import type { ProofResult, ProofRun } from '@omniop/contracts';

export type AnswerFilter = 'all' | 'differ' | 'review';

/** What an answer came to: the person's mark wins over the automatic check. */
export function outcomeOf(r: ProofResult): 'pass' | 'fail' | 'review' | 'error' | 'none' {
  if (r.status === 'failed') return 'error';
  if (r.status !== 'done') return 'none';
  const pass = r.humanPass ?? r.autoPass;
  return pass === null ? 'review' : pass ? 'pass' : 'fail';
}

/**
 * The examples a filter shows. Models differ on an example when at least one was correct and at
 * least one was wrong or returned an error; answers not run or waiting for review do not count.
 */
export function casesFor(run: ProofRun, filter: AnswerFilter): string[] {
  return run.cases
    .filter((c) => {
      if (filter === 'all') return true;
      const outcomes = run.results.filter((r) => r.caseId === c.id).map(outcomeOf);
      if (filter === 'review') return outcomes.includes('review');
      return outcomes.includes('pass') && (outcomes.includes('fail') || outcomes.includes('error'));
    })
    .map((c) => c.id);
}
