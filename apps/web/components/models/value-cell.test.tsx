import type { ResolvedField } from '@omniop/contracts';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { en } from '../../lib/i18n/en';
import { ValueCell } from './value-cell';

const t = en.models;
const now = new Date('2026-12-12T00:00:00.000Z');
const source = (sourceId: string, value: string, confirmed = '2026-12-11T03:17:00.000Z') => ({
  sourceId,
  value,
  firstSeenAt: '2026-12-01T03:17:00.000Z',
  lastConfirmedAt: confirmed,
});
const field = (overrides: Partial<ResolvedField>): ResolvedField => ({
  value: '0.3',
  status: 'agreed',
  stale: false,
  sources: [source('models-dev', '0.3'), source('litellm', '0.3')],
  ...overrides,
});

describe('ValueCell', () => {
  it.each([
    ['verified', t.status.verified],
    ['agreed', t.status.agreed],
    ['single-source', t.status['single-source']],
  ] as const)('a %s value shows its plain status', (status, word) => {
    render(<ValueCell field="input_price" resolved={field({ status })} now={now} />);
    expect(screen.getAllByText('USD 0.30')[0]).toBeVisible();
    expect(screen.getByText(word)).toBeInTheDocument();
  });

  it('a missing value says Not listed, never zero', () => {
    render(<ValueCell field="input_price" resolved={undefined} now={now} />);
    expect(screen.getByText(t.status.unknown)).toBeInTheDocument();
    expect(screen.queryByText(/0\.00/)).toBeNull();
  });

  it('a disputed value names the disagreement and lists both sources with dates', async () => {
    render(
      <ValueCell
        field="input_price"
        resolved={field({
          value: null,
          status: 'disputed',
          sources: [source('models-dev', '0.75'), source('litellm', '1.25')],
        })}
        now={now}
      />,
    );
    expect(screen.getByText(t.status.disputed)).toBeInTheDocument();
    // A disagreement is never hidden: each source's value shows without opening anything.
    expect(screen.getByText('models.dev')).toBeVisible();
    expect(screen.getByText('USD 1.25')).toBeVisible();
    expect(screen.getByText('models.dev')).toBeInTheDocument();
    expect(screen.getByText('USD 0.75')).toBeInTheDocument();
    expect(screen.getByText('USD 1.25')).toBeInTheDocument();
    expect(screen.getAllByText(/Confirmed 11 Dec 2026/)).toHaveLength(2);
  });

  it('a catalog status reads as a word', () => {
    render(
      <ValueCell
        field="status"
        resolved={field({
          value: 'deprecated',
          status: 'single-source',
          sources: [source('models-dev', 'deprecated')],
        })}
        now={now}
      />,
    );
    expect(screen.getAllByText('Deprecated')[0]).toBeVisible();
  });

  it('a stale value says for how long it has not been confirmed', () => {
    render(
      <ValueCell
        field="input_price"
        resolved={field({
          stale: true,
          sources: [source('models-dev', '0.3', '2026-12-03T00:00:00.000Z')],
        })}
        now={now}
      />,
    );
    expect(screen.getByText(t.stale(9))).toBeInTheDocument();
  });
});
