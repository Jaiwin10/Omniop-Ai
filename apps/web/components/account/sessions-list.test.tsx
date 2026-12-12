import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { SessionsList } from './sessions-list';

const t = en.account.sessions;
afterEach(() => vi.unstubAllGlobals());

const at = '2026-12-01T10:00:00.000Z';
const current = {
  id: '00000000-0000-4000-8000-000000000001',
  device: 'Chrome on macOS',
  signedInAt: at,
  lastActiveAt: at,
  current: true,
};
const phone = {
  ...current,
  id: '00000000-0000-4000-8000-000000000002',
  device: 'Safari on iOS',
  current: false,
};
const unknown = {
  ...current,
  id: '00000000-0000-4000-8000-000000000003',
  device: null,
  current: false,
};

describe('SessionsList', () => {
  it('lists devices and marks this one', async () => {
    stubFetch({
      'GET /api/v1/me/sessions': { status: 200, body: { sessions: [current, phone, unknown] } },
    });
    render(<SessionsList />);
    expect(await screen.findByText('Safari on iOS')).toBeInTheDocument();
    expect(screen.getByText(t.thisDevice)).toBeInTheDocument();
    expect(screen.getByText(t.unknownDevice)).toBeInTheDocument();
    // No sign-out button for the current device.
    expect(screen.queryByRole('button', { name: t.signOutLabel('Chrome on macOS') })).toBeNull();
  });

  it('signs out one device', async () => {
    const { calls } = stubFetch({
      'GET /api/v1/me/sessions': { status: 200, body: { sessions: [current, phone] } },
      [`DELETE /api/v1/me/sessions/${phone.id}`]: { status: 204 },
    });
    render(<SessionsList />);
    await userEvent.click(
      await screen.findByRole('button', { name: t.signOutLabel('Safari on iOS') }),
    );
    await waitFor(() => expect(screen.queryByText('Safari on iOS')).toBeNull());
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE' });
    expect(screen.getByText(t.onlyThis)).toBeInTheDocument();
  });

  it('signs out everywhere else with the sign-in library', async () => {
    stubFetch({
      'GET /api/v1/me/sessions': { status: 200, body: { sessions: [current, phone, unknown] } },
      'POST /api/v1/auth/revoke-other-sessions': { status: 200, body: { status: true } },
    });
    render(<SessionsList />);
    await userEvent.click(await screen.findByRole('button', { name: t.signOutOthers }));
    expect(await screen.findByText(t.done)).toBeInTheDocument();
    expect(screen.queryByText('Safari on iOS')).toBeNull();
  });

  it('says so when the list cannot load', async () => {
    stubFetch({ 'GET /api/v1/me/sessions': { status: 500, body: {} } });
    render(<SessionsList />);
    expect(await screen.findByRole('alert')).toHaveTextContent(t.loadFailed);
  });
});
