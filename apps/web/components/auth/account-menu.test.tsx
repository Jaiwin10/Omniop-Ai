import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { ViewerProvider } from '../viewer-provider';
import { AccountMenu } from './account-menu';

const t = en.accountMenu;
const me = (isAdmin: boolean) => ({
  user: { id: '6f1c2d1e-0000-4000-8000-000000000001', email: 'ana@example.com', name: '' },
  workspace: { id: '6f1c2d1e-0000-4000-8000-000000000002', name: 'Personal' },
  isAdmin,
  privacy: { usageLearning: false },
});

function stubViewer(viewer: unknown) {
  const fetchMock = vi.fn(
    async (_input: RequestInfo | URL) => new Response(JSON.stringify({ viewer }), { status: 200 }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('AccountMenu', () => {
  it('offers to sign in when nobody is signed in', async () => {
    const fetchMock = stubViewer(null);
    render(
      <ViewerProvider>
        <AccountMenu />
      </ViewerProvider>,
    );
    expect(await screen.findByRole('link', { name: t.signIn })).toHaveAttribute('href', '/sign-in');
    // Asking "who is viewing" is public: no failed request for signed-out visitors.
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('/api/v1/viewer');
  });

  it('opens a menu for a member, with Admin only for admins', async () => {
    stubViewer(me(false));
    const { unmount } = render(
      <ViewerProvider>
        <AccountMenu />
      </ViewerProvider>,
    );
    await userEvent.click(await screen.findByRole('button', { name: t.menu }));
    expect(screen.getByRole('link', { name: t.account })).toHaveAttribute('href', '/account');
    expect(screen.queryByRole('link', { name: t.admin })).toBeNull();
    expect(screen.getByRole('button', { name: t.signOut })).toBeInTheDocument();
    unmount();

    stubViewer(me(true));
    render(
      <ViewerProvider>
        <AccountMenu />
      </ViewerProvider>,
    );
    await userEvent.click(await screen.findByRole('button', { name: t.menu }));
    expect(screen.getByRole('link', { name: t.admin })).toHaveAttribute('href', '/admin');
  });
});
