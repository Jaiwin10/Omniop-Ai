import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { InviteForm } from './invite-form';

const t = en.admin.invite;
afterEach(() => vi.unstubAllGlobals());

describe('InviteForm', () => {
  it('says so, with the link to share, when the invite email could not be sent', async () => {
    stubFetch({
      'POST /api/v1/admin/invites': {
        status: 201,
        body: {
          id: '6f1c2d1e-0000-4000-8000-000000000003',
          email: 'ben@example.com',
          status: 'pending',
          createdAt: '2026-12-02T10:00:00.000Z',
          expiresAt: '2027-01-01T10:00:00.000Z',
          emailSent: false,
        },
      },
    });
    const onInvited = vi.fn();
    render(<InviteForm onInvited={onInvited} />);
    await userEvent.type(screen.getByLabelText(t.emailLabel), 'ben@example.com');
    await userEvent.click(screen.getByRole('button', { name: t.submit }));
    expect(await screen.findByText(t.notSent)).toBeInTheDocument();
    expect(screen.getByText(/\/sign-in\?email=ben%40example\.com/)).toBeInTheDocument();
    expect(onInvited).toHaveBeenCalledOnce();
  });
});
