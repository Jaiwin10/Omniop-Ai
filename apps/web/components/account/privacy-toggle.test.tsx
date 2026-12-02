import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { PrivacyToggle } from './privacy-toggle';

const t = en.account.privacy;
afterEach(() => vi.unstubAllGlobals());

describe('PrivacyToggle', () => {
  it('starts off, saves the choice and shows what was saved', async () => {
    const { calls } = stubFetch({
      'PATCH /api/v1/me/privacy': { status: 200, body: { usageLearning: true } },
    });
    render(<PrivacyToggle initial={false} />);
    const toggle = screen.getByRole('switch', { name: t.usageLearning });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
    expect(calls[0]).toMatchObject({ method: 'PATCH', body: { usageLearning: true } });
  });

  it('goes back and says so when saving fails', async () => {
    stubFetch({ 'PATCH /api/v1/me/privacy': { status: 500, body: {} } });
    render(<PrivacyToggle initial={false} />);
    await userEvent.click(screen.getByRole('switch', { name: t.usageLearning }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t.saveFailed);
    expect(screen.getByRole('switch', { name: t.usageLearning })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });
});
