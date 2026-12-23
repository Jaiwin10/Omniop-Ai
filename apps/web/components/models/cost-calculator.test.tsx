import type { ModelSummary, ResolvedField } from '@omniop/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { CostCalculator } from './cost-calculator';

const t = en.costCalculator;
const fact = (value: string | null, status: ResolvedField['status'] = 'agreed'): ResolvedField => ({
  value,
  status,
  stale: false,
  sources: [],
});
const model = (fields: ModelSummary['fields']): ModelSummary => ({
  providerId: 'acme',
  providerName: 'Acme',
  modelKey: 'm',
  displayName: 'Model M',
  fields,
});
const prices = { input_price: fact('0.30'), output_price: fact('2.50') };

beforeEach(() => stubFetch({}));
afterEach(() => vi.unstubAllGlobals());

describe('CostCalculator', () => {
  it('works out the month from the listed prices and the numbers shown', async () => {
    render(<CostCalculator model={model(prices)} />);
    // 1,000 people × 20 uses × (1,500 in at 0.30 + 400 out at 2.50, per million).
    expect(screen.getByText('USD 29.00')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(t.job), 'summarization');
    // 2,000 in and 300 out: 12 + 15.
    expect(screen.getByText('USD 27.00')).toBeInTheDocument();
    const people = screen.getByLabelText(t.fields.people);
    await userEvent.clear(people);
    expect(screen.getByText(t.invalid)).toBeInTheDocument();
    await userEvent.type(people, '10000');
    expect(screen.getByText('USD 270.00')).toBeInTheDocument();
  });

  it('stress-tests the same numbers when asked', async () => {
    render(<CostCalculator model={model(prices)} />);
    expect(screen.queryByText(en.twin.figures.bad.label)).not.toBeInTheDocument();
    await userEvent.click(screen.getByText(t.stress));
    expect(await screen.findByText(/^Your plan says USD 29\.00 a month\./)).toBeInTheDocument();
    expect(screen.getByText(en.twin.figures.bad.label)).toBeInTheDocument();
  });

  it('gives the range between the sources when they disagree', () => {
    const source = (sourceId: string, value: string) => ({
      sourceId,
      value,
      firstSeenAt: '2026-12-01T00:00:00.000Z',
      lastConfirmedAt: '2026-12-02T00:00:00.000Z',
    });
    const output_price = {
      ...fact(null, 'disputed'),
      sources: [source('models-dev', '10'), source('litellm', '2.50')],
    };
    render(<CostCalculator model={model({ ...prices, output_price })} />);
    // 9 for the text sent; 8M tokens written at 2.50 or at 10.
    expect(screen.getByText('USD 29.00 – USD 89.00')).toBeInTheDocument();
    expect(screen.getByText(t.disputed)).toBeInTheDocument();
  });

  it('gives no figure when no source lists a full price', () => {
    render(<CostCalculator model={model({ input_price: fact('0.30') })} />);
    expect(screen.getByText(t.unlisted)).toBeInTheDocument();
  });

  it('stays away from models that do not write text', () => {
    render(<CostCalculator model={model({ ...prices, output_modalities: fact('image') })} />);
    expect(screen.queryByRole('region')).toBeNull();
  });
});
