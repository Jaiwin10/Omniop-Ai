import type { ModelDetail } from '@omniop/contracts';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { en } from '../../lib/i18n/en';
import { Compare } from './compare';
import { DetailView } from './detail';

const t = en.models;
const src = (sourceId: string, value: string) => ({
  sourceId,
  value,
  firstSeenAt: '2026-12-01T03:17:00.000Z',
  lastConfirmedAt: '2026-12-05T03:17:00.000Z',
});
const detail = (
  key: string,
  name: string,
  price: string,
  extra: Partial<ModelDetail> = {},
): ModelDetail => ({
  model: {
    providerId: 'google',
    providerName: 'Google',
    modelKey: key,
    displayName: name,
    fields: {
      input_price: {
        value: price,
        status: 'agreed',
        stale: false,
        sources: [src('models-dev', price), src('litellm', price)],
      },
      context_window: {
        value: '1048576',
        status: 'single-source',
        stale: false,
        sources: [src('models-dev', '1048576')],
      },
    },
  },
  history: [],
  openDisputes: [],
  ...extra,
});

describe('DetailView', () => {
  it('groups facts and says plainly what is not listed', () => {
    render(<DetailView detail={detail('gemini-a', 'Gemini A', '0.3')} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Gemini A' })).toBeInTheDocument();
    for (const group of Object.values(t.groups)) {
      expect(screen.getByRole('heading', { level: 2, name: group })).toBeInTheDocument();
    }
    const limits = screen.getByRole('region', { name: t.groups.limits });
    expect(within(limits).getAllByText(t.status.unknown).length).toBeGreaterThan(0);
  });

  it('names open disputes', () => {
    render(
      <DetailView
        detail={detail('gemini-b', 'Gemini B', '1', {
          openDisputes: ['input_price', 'output_price'],
        })}
      />,
    );
    expect(screen.getByText(t.disputedFields('Input price, Output price'))).toBeInTheDocument();
  });

  it('lists what changed with the dates each value was seen', () => {
    render(
      <DetailView
        detail={detail('gemini-c', 'Gemini C', '0.35', {
          history: [
            {
              field: 'input_price',
              sourceId: 'models-dev',
              sourceName: 'models.dev',
              value: '0.35',
              firstSeenAt: '2026-12-05T03:17:00.000Z',
              lastConfirmedAt: '2026-12-06T03:17:00.000Z',
            },
            {
              field: 'input_price',
              sourceId: 'models-dev',
              sourceName: 'models.dev',
              value: '0.3',
              firstSeenAt: '2026-12-01T03:17:00.000Z',
              lastConfirmedAt: '2026-12-04T03:17:00.000Z',
            },
            {
              field: 'context_window',
              sourceId: 'models-dev',
              sourceName: 'models.dev',
              value: '1048576',
              firstSeenAt: '2026-12-01T03:17:00.000Z',
              lastConfirmedAt: '2026-12-06T03:17:00.000Z',
            },
          ],
        })}
      />,
    );
    const changes = screen.getByRole('region', { name: t.changes });
    expect(within(changes).getByText('USD 0.35')).toBeInTheDocument();
    expect(within(changes).getByText('USD 0.30')).toBeInTheDocument();
    expect(within(changes).getByText(/5 Dec 2026/)).toBeInTheDocument();
    expect(within(changes).getByText(/1 Dec 2026/)).toBeInTheDocument();
    expect(within(changes).queryByText('1,048,576')).toBeNull();
  });
});

describe('Compare', () => {
  it('marks rows that differ in words, leaves equal rows plain, and never picks a winner', () => {
    render(<Compare details={[detail('a', 'Model A', '0.3'), detail('b', 'Model B', '1.25')]} />);
    const price = screen.getByRole('row', { name: new RegExp(t.fields.input_price ?? '') });
    expect(within(price).getByText(t.differs)).toBeInTheDocument();
    const context = screen.getByRole('row', { name: new RegExp(t.fields.context_window ?? '') });
    expect(within(context).queryByText(t.differs)).toBeNull();
    expect(screen.queryByText(/best|winner|recommended/i)).toBeNull();
  });
});
