import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { en } from '../../../lib/i18n/en';
import { DisputesTable } from './disputes-table';

const t = en.registry.disputes;
const dispute = {
  id: '6f1c2d1e-0000-4000-8000-00000000000c',
  offeringId: '6f1c2d1e-0000-4000-8000-00000000000d',
  providerId: 'google',
  providerName: 'Google',
  modelKey: 'gemini-2.5-pro',
  displayName: 'Gemini 2.5 Pro',
  field: 'input_price',
  values: [
    { sourceId: 'models-dev', sourceName: 'models.dev', value: '0.75' },
    { sourceId: 'litellm', sourceName: 'LiteLLM', value: '1.25' },
  ],
  openedAt: '2026-12-02T03:17:00.000Z',
  updatedAt: '2026-12-02T03:17:00.000Z',
};

describe('DisputesTable', () => {
  it('shows the model, the value in plain words and what each source says', () => {
    render(<DisputesTable disputes={[dispute]} total={1} onResolved={vi.fn()} />);
    const row = screen.getByRole('row', { name: /Gemini 2.5 Pro/ });
    expect(within(row).getByText('Google')).toBeInTheDocument();
    expect(within(row).getByText(en.registry.fields.input_price)).toBeInTheDocument();
    expect(within(row).getByText('models.dev')).toBeInTheDocument();
    expect(within(row).getByText('0.75')).toBeInTheDocument();
    expect(within(row).getByText('1.25')).toBeInTheDocument();
  });

  it('opens the resolve form for one dispute at a time', async () => {
    render(<DisputesTable disputes={[dispute]} total={1} onResolved={vi.fn()} />);
    expect(screen.queryByLabelText(en.registry.resolve.value)).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', {
        name: `${t.resolve} Gemini 2.5 Pro, ${en.registry.fields.input_price}`,
      }),
    );
    expect(screen.getByLabelText(en.registry.resolve.value)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.cancel }));
    expect(screen.queryByLabelText(en.registry.resolve.value)).not.toBeInTheDocument();
  });

  it('says how many are shown when the queue is longer', () => {
    render(<DisputesTable disputes={[dispute]} total={40} onResolved={vi.fn()} />);
    expect(screen.getByText(t.showing(1, 40))).toBeInTheDocument();
  });

  it('says so when every source agrees', () => {
    render(<DisputesTable disputes={[]} total={0} onResolved={vi.fn()} />);
    expect(screen.getByText(t.empty)).toBeInTheDocument();
  });
});
