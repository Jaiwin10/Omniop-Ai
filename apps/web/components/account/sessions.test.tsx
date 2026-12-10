import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { OtherSessions } from './sessions';

afterEach(() => vi.unstubAllGlobals());

describe('OtherSessions', () => {
  it('signs out every other device and says so', async () => {
    const api = stubFetch({
      'POST /api/v1/auth/revoke-other-sessions': { status: 200, body: { status: true } },
    });
    render(<OtherSessions />);
    await userEvent.click(screen.getByRole('button', { name: en.account.sessions.signOutOthers }));
    expect(api.calls[0]).toMatchObject({
      method: 'POST',
      path: '/api/v1/auth/revoke-other-sessions',
    });
    expect(await screen.findByText(en.account.sessions.done)).toBeTruthy();
  });
});
