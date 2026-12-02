import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { en } from '../../../lib/i18n/en';
import { RunsTable } from './runs-table';

const run = (overrides = {}) => ({
  id: '6f1c2d1e-0000-4000-8000-00000000000b',
  sourceId: 'models-dev',
  sourceName: 'models.dev',
  status: 'succeeded' as const,
  startedAt: '2026-12-02T03:17:00.000Z',
  finishedAt: '2026-12-02T03:17:05.000Z',
  counts: { offerings: 9813, inserted: 12, confirmed: 45981, disputesOpened: 1 },
  error: null,
  ...overrides,
});

describe('RunsTable', () => {
  it('shows each source with its status and what the run changed', () => {
    render(<RunsTable runs={[run()]} />);
    expect(screen.getByText('models.dev')).toBeInTheDocument();
    expect(screen.getByText(en.registry.runs.statuses.succeeded)).toBeInTheDocument();
    expect(screen.getByText('9,813')).toBeInTheDocument();
    expect(screen.getByText('45,981')).toBeInTheDocument();
  });

  it('says why a run failed', () => {
    render(
      <RunsTable
        runs={[
          run({
            sourceId: 'litellm',
            sourceName: 'LiteLLM',
            status: 'failed',
            counts: null,
            error: 'timeout',
          }),
        ]}
      />,
    );
    expect(screen.getByText(en.registry.runs.statuses.failed)).toBeInTheDocument();
    expect(screen.getByText(/timeout/)).toBeInTheDocument();
  });
});
