import type { BlueprintView, EconomicsView } from '@omniop/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { MoneyProvider } from '../money-provider';
import { UnitEconomics } from './simulator';

const t = en.economics;
const PROJECT = '6f1c2d1e-0000-4000-8000-0000000000f1';
const option = (id: string, title: string, input: string): BlueprintView['options'][number] => ({
  id,
  profiles: ['cheapest'],
  title,
  criterion: '',
  choices: [
    {
      componentId: 'summarization',
      capability: 'summarization',
      componentName: 'Summaries',
      verdict: 'ai_needed',
      kind: 'model',
      model: {
        offeringId: '6f1c2d1e-0000-4000-8000-000000000001',
        providerId: 'acme',
        modelKey: 'm',
        displayName: 'Model M',
        inputPerM: input,
        outputPerM: '4',
        stale: false,
      },
      why: '',
      callsPerMonth: 10000,
      tokensInPerCall: 2000,
      tokensOutPerCall: 300,
      monthlyUsd: '32.000000000',
    },
  ],
  monthlyUsd: '32.000000000',
  rangeUsd: { low: '16.000000000', high: '64.000000000' },
  notes: [],
  graph: { nodes: [], edges: [] },
});
const blueprint: BlueprintView = {
  generation: 1,
  briefVersion: 1,
  briefChanged: false,
  createdAt: '2026-12-03T10:00:00.000Z',
  assumptions: [],
  options: [
    option('6f1c2d1e-0000-4000-8000-0000000000b1', 'Cheapest working', '1'),
    option('6f1c2d1e-0000-4000-8000-0000000000b2', 'Most capable on paper', '3'),
  ],
};
const economics: EconomicsView = {
  inputs: {
    pricePerCustomer: '0',
    payingPercent: 100,
    paymentFeePercent: 0,
    paymentFeeFixed: '0',
    hostingMonthly: '0',
    otherMonthly: '0',
  },
  usesPerPerson: 10,
  usesOrigin: 'answered',
  saved: false,
};
const path = `/api/v1/projects/${PROJECT}/economics`;

afterEach(() => vi.unstubAllGlobals());

async function setup() {
  const api = stubFetch({
    [`GET ${path}`]: { status: 200, body: economics },
    [`PUT ${path}`]: { status: 200, body: { ...economics, saved: true } },
  });
  render(<UnitEconomics projectId={PROJECT} view={blueprint} />);
  const table = await screen.findByRole('table', { name: t.tableCaption });
  return { api, table };
}

describe('UnitEconomics', () => {
  it('prices the option at four audience sizes, labelled as estimates', async () => {
    const { table } = await setup();
    for (const people of ['100', '1,000', '10,000', '100,000']) {
      expect(within(table).getByRole('columnheader', { name: `${people} people` })).toBeTruthy();
    }
    const ai = within(table).getByRole('row', { name: /AI models/ });
    expect(ai.textContent).toContain('USD 3.20');
    expect(ai.textContent).toContain('USD 3,200.00');
    expect(screen.getByText(t.hostingMissing)).toBeTruthy();
    expect(screen.getByText(t.uses(10, 'you answered'))).toBeTruthy();
  });

  it('recalculates as figures change, without asking the server', async () => {
    const { api, table } = await setup();
    const before = api.calls.length;
    const price = screen.getByLabelText(t.fields.pricePerCustomer('USD'));
    await userEvent.clear(price);
    await userEvent.type(price, '10');
    const fees = screen.getByLabelText(t.fields.hostingMonthly('USD'));
    await userEvent.clear(fees);
    await userEvent.type(fees, '50');
    // 100 people all paying USD 10: revenue 1,000; costs 3.20 AI + 50 hosting.
    expect(within(table).getByRole('row', { name: /Margin/ }).textContent).toContain('USD 946.80');
    expect(screen.getByText(t.breakEven('6'))).toBeTruthy();
    expect(api.calls.length).toBe(before);
  });

  it('shows a loss with a minus sign and switches options', async () => {
    const { table } = await setup();
    const hosting = screen.getByLabelText(t.fields.hostingMonthly('USD'));
    await userEvent.clear(hosting);
    await userEvent.type(hosting, '50');
    expect(within(table).getByRole('row', { name: /Margin/ }).textContent).toContain('−USD 53.20');
    expect(screen.getByText(t.noPrice)).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText(t.option), 'Most capable on paper');
    // Input at USD 3 per million: 6.00 + 1.20 = 7.20 for 100 people.
    expect(within(table).getByRole('row', { name: /AI models/ }).textContent).toContain('USD 7.20');
  });

  it('applies scenarios and saves only the figures', async () => {
    const { api, table } = await setup();
    await userEvent.click(screen.getByLabelText(t.scenarios.double));
    expect(within(table).getByRole('row', { name: /AI models/ }).textContent).toContain('USD 6.40');
    const price = screen.getByLabelText(t.fields.pricePerCustomer('USD'));
    await userEvent.clear(price);
    await userEvent.type(price, '19.99');
    await userEvent.click(screen.getByRole('button', { name: t.save }));
    const put = api.calls.find((c) => c.method === 'PUT');
    expect(put?.body).toEqual({ ...economics.inputs, pricePerCustomer: '19.99', currency: 'USD' });
    expect(await screen.findByText(t.saved)).toBeTruthy();
  });

  it('keeps the last valid figures and explains a mistyped one', async () => {
    const { table } = await setup();
    const price = screen.getByLabelText(t.fields.pricePerCustomer('USD'));
    await userEvent.clear(price);
    await userEvent.type(price, 'ten');
    expect(screen.getByText(t.invalid)).toBeTruthy();
    expect(screen.getByRole('button', { name: t.save }).hasAttribute('disabled')).toBe(true);
    expect(within(table).getByRole('row', { name: /AI models/ }).textContent).toContain('USD 3.20');
  });

  it('works in rupees for someone with a rupee budget, and says where the rate is from', async () => {
    const api = stubFetch({
      [`GET ${path}`]: { status: 200, body: economics },
      [`PUT ${path}`]: { status: 200, body: { ...economics, saved: true } },
      'GET /api/v1/exchange-rates': {
        status: 200,
        body: {
          rates: {
            date: '2026-12-11',
            source: 'European Central Bank euro reference rates',
            perUsd: { USD: '1', INR: '92.500000' },
          },
        },
      },
    });
    render(
      <MoneyProvider budget="INR">
        <UnitEconomics projectId={PROJECT} view={blueprint} />
      </MoneyProvider>,
    );
    const price = await screen.findByLabelText(t.fields.pricePerCustomer('INR'));
    await userEvent.clear(price);
    await userEvent.type(price, '499');
    const table = screen.getByRole('table', { name: t.tableCaption });
    // 100 people: AI USD 3.20 at 92.5 = INR 296; revenue 499 × 100, never converted.
    expect(within(table).getByRole('row', { name: /AI models/ }).textContent).toContain(
      'INR 296.00',
    );
    expect(within(table).getByRole('row', { name: /Revenue/ }).textContent).toContain(
      'INR 49,900.00',
    );
    expect(
      screen.getByText(/1 USD = 92\.50 INR \(European Central Bank .*11 Dec 2026\)/),
    ).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: t.save }));
    expect(api.calls.find((c) => c.method === 'PUT')?.body).toMatchObject({
      currency: 'INR',
      pricePerCustomer: '499',
    });
  });

  it('keeps saved figures in their own currency, and shows no table without its rate', async () => {
    stubFetch({
      [`GET ${path}`]: {
        status: 200,
        body: { ...economics, saved: true, inputs: { ...economics.inputs, currency: 'INR' } },
      },
    });
    render(<UnitEconomics projectId={PROJECT} view={blueprint} />);
    expect(await screen.findByText(t.noRate('INR'))).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
