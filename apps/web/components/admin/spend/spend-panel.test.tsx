import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../../lib/i18n/en';
import { stubFetch } from '../../../test/fetch-stub';
import { SpendPanel } from './spend-panel';

const t = en.admin.spend;
const summary = (overrides = {}) => ({
  month: '2026-12',
  capUsd: '10.000000000',
  spentUsd: '0.000300000',
  reservedUsd: '0.000000000',
  paused: false,
  byDay: [{ day: '2026-12-02', usd: '0.000300000' }],
  byModel: [{ model: 'google/gemini-3.5-flash-lite', usd: '0.000300000', calls: 2 }],
  ...overrides,
});

afterEach(() => vi.unstubAllGlobals());

describe('SpendPanel', () => {
  it('shows the month against the cap, with a meter and the models used', async () => {
    stubFetch({ 'GET /api/v1/admin/ai/spend': { status: 200, body: summary() } });
    render(<SpendPanel />);
    expect(await screen.findByText(t.used('USD 0.0003', 'USD 10.00'))).toBeInTheDocument();
    const meter = screen.getByRole('meter', { name: t.meter });
    expect(meter).toHaveAttribute('value', '0.0003');
    expect(meter).toHaveAttribute('max', '10');
    expect(screen.getByText('google/gemini-3.5-flash-lite')).toBeInTheDocument();
    expect(screen.getByText(t.calls(2))).toBeInTheDocument();
  });

  it('asks before pausing, then pauses', async () => {
    const { calls } = stubFetch({
      'GET /api/v1/admin/ai/spend': { status: 200, body: summary() },
      'PUT /api/v1/admin/ai/pause': { status: 200, body: { paused: true } },
    });
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    render(<SpendPanel />);
    const toggle = await screen.findByRole('switch', { name: t.pause });
    await userEvent.click(toggle);
    expect(confirm).toHaveBeenCalledWith(t.confirmPause);
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    confirm.mockReturnValue(true);
    await userEvent.click(toggle);
    await vi.waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ paused: true });
  });

  it('says when AI is paused', async () => {
    stubFetch({ 'GET /api/v1/admin/ai/spend': { status: 200, body: summary({ paused: true }) } });
    render(<SpendPanel />);
    expect(await screen.findByText(t.pausedNote)).toBeInTheDocument();
  });
});
