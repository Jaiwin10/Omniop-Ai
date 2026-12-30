import type { Assumption, ProofRun } from '@omniop/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { en } from '../../lib/i18n/en';
import { AtYourScale } from './at-scale';

const t = en.prooflab.runs.scale;

const summary = (modelKey: string, displayName: string, cases: number, passed: number) => ({
  providerId: 'google',
  modelKey,
  displayName,
  cases,
  passed,
  failed: cases - passed,
  needsReview: 0,
  errors: 0,
  retries: 0,
  medianLatencyMs: 300,
  inputTokens: 0,
  outputTokens: 0,
  costUsd: '0.000000000',
  costPerSuccessUsd: null,
});
const call = (modelKey: string, caseId: string, costUsd: string) => ({
  id: crypto.randomUUID(),
  caseId,
  providerId: 'google',
  modelKey,
  status: 'done' as const,
  output: 'x',
  autoPass: true,
  reason: '',
  humanPass: null,
  latencyMs: 300,
  inputTokens: 10,
  outputTokens: 10,
  costUsd,
  attempts: 1,
  errorKind: null,
});

// Pro: 10 of 10 right at USD 0.0005 a call; Lite: 9 of 10 right at USD 0.00001 a call.
const cases = Array.from({ length: 10 }, (_, i) => `c${i}`);
const pro = summary('pro', 'Gemini Pro', 10, 10);
const lite = summary('lite', 'Gemini Lite', 10, 9);
const run = {
  summary: [pro, lite],
  results: [
    ...cases.map((c) => call('pro', c, '0.000500000')),
    ...cases.map((c) => call('lite', c, '0.000010000')),
  ],
} as unknown as ProofRun;

const plan: Assumption[] = [
  { id: 'monthlyUsers', label: 'People per month', value: '1000', origin: 'stated' },
  { id: 'requestsPerUserPerMonth', label: 'Uses', value: '20', origin: 'assumed' },
];

describe('AtYourScale', () => {
  it('turns the verdict into a monthly bill and wrong answers, at the plan’s own scale', async () => {
    render(<AtYourScale run={run} assumptions={plan} best={pro} />);
    expect(screen.getByText(t.planned('20,000', '1,000', '20', true))).toBeTruthy();
    expect(
      screen.getByText(
        `${t.bestCosts('Gemini Pro', 'USD 10.00', '20,000')} ${t.cheaperCosts('Gemini Lite', 'USD 0.20', 50, '2,000')}`,
      ),
    ).toBeTruthy();
    const table = screen.getByRole('table', { name: t.caption });
    expect(within(table).getByRole('row', { name: /Gemini Lite/ }).textContent).toContain(
      t.wrongOf('2,000', '20,000'),
    );
    // Another scale recalculates everything.
    await userEvent.selectOptions(screen.getByLabelText(t.uses), '1000000');
    expect(within(table).getByRole('row', { name: /Gemini Pro/ }).textContent).toContain(
      'USD 500.00',
    );
    expect(screen.getByRole('option', { name: t.fromPlan('20,000') })).toBeTruthy();
  });

  it('says so when the plan has no audience figures, and names no cheaper model when there is none', () => {
    render(<AtYourScale run={run} assumptions={[]} best={lite} />);
    expect(screen.getByText(t.noPlan('10,000'))).toBeTruthy();
    expect(screen.getByText(t.bestCosts('Gemini Lite', 'USD 0.10', '10,000'))).toBeTruthy();
  });
});
