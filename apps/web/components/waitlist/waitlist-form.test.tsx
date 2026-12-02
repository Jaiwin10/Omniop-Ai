import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { WaitlistForm } from './waitlist-form';

const t = en.waitlist;
afterEach(() => vi.unstubAllGlobals());

describe('WaitlistForm', () => {
  it('thanks the person once they are on the list', async () => {
    const { calls } = stubFetch({
      'POST /api/v1/waitlist': { status: 202, body: { status: 'received' } },
    });
    render(<WaitlistForm initialEmail="" />);
    await userEvent.type(screen.getByLabelText(t.emailLabel), 'ana@example.com');
    await userEvent.type(screen.getByLabelText(t.noteLabel), 'A tutoring marketplace');
    await userEvent.click(screen.getByRole('button', { name: t.submit }));
    expect(await screen.findByText(t.success)).toBeInTheDocument();
    expect(calls[0]?.body).toEqual({ email: 'ana@example.com', note: 'A tutoring marketplace' });
  });

  it('explains what to fix when the request is refused', async () => {
    stubFetch({
      'POST /api/v1/waitlist': {
        status: 400,
        body: { error: { code: 'invalid_request', message: 'x', requestId: 'r' } },
      },
    });
    render(<WaitlistForm initialEmail="ana@example.com" />);
    await userEvent.click(screen.getByRole('button', { name: t.submit }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t.errors.invalid);
  });
});
