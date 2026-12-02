import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { DeleteAccount } from './delete-account';

const t = en.account.delete;
afterEach(() => vi.unstubAllGlobals());

describe('DeleteAccount', () => {
  it('stays disabled until the email is typed, however it is spelled', async () => {
    render(<DeleteAccount email="ana@example.com" />);
    const confirm = screen.getByRole('button', { name: t.confirm });
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByLabelText(t.typeEmail), ' ANA@example.com ');
    expect(confirm).toBeEnabled();
  });

  it('asks for a fresh sign-in when the session is old', async () => {
    stubFetch({
      'DELETE /api/v1/me': {
        status: 403,
        body: { error: { code: 'session_not_fresh', message: 'x', requestId: 'r' } },
      },
    });
    render(<DeleteAccount email="ana@example.com" />);
    await userEvent.type(screen.getByLabelText(t.typeEmail), 'ana@example.com');
    await userEvent.click(screen.getByRole('button', { name: t.confirm }));
    expect(await screen.findByText(t.notFresh)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t.signInAgain })).toHaveAttribute(
      'href',
      '/sign-in?next=/account&reauth=1',
    );
  });
});
