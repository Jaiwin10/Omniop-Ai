import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { SignInForm } from './sign-in-form';

const t = en.auth;
type Route = { status: number; body?: unknown };

function stubApi(routes: Record<string, Route>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    const route = routes[path] ?? { status: 404, body: {} };
    return new Response(route.body === undefined ? null : JSON.stringify(route.body), {
      status: route.status,
      headers: { 'content-type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const METHODS = '/api/v1/sign-in-methods';
const SEND = '/api/v1/auth/email-otp/send-verification-otp';

afterEach(() => vi.unstubAllGlobals());

describe('SignInForm', () => {
  it('asks for the code next, without saying whether the email is invited', async () => {
    stubApi({
      [METHODS]: { status: 200, body: { email: true, google: false, github: false } },
      [SEND]: { status: 200, body: { success: true } },
    });
    render(<SignInForm next="/" initialEmail="" initialError={null} />);
    await userEvent.type(screen.getByLabelText(t.emailLabel), 'Ana@Example.com');
    await userEvent.click(screen.getByRole('button', { name: t.sendCode }));
    expect(await screen.findByText(t.codeSent)).toBeInTheDocument();
    expect(screen.getByLabelText(t.codeLabel)).toHaveAttribute('autocomplete', 'one-time-code');
    expect(screen.getByRole('link', { name: t.joinWaitlist })).toHaveAttribute('href', '/waitlist');
  });

  it('with sign-up open, mentions no invite or waitlist', async () => {
    stubApi({
      [METHODS]: {
        status: 200,
        body: { email: true, google: false, github: false, signup: 'open' },
      },
      [SEND]: { status: 200, body: { success: true } },
    });
    render(<SignInForm next="/" initialEmail="" initialError={null} />);
    await screen.findByRole('button', { name: t.sendCode });
    await userEvent.type(screen.getByLabelText(t.emailLabel), 'ana@example.com');
    await userEvent.click(screen.getByRole('button', { name: t.sendCode }));
    expect(await screen.findByText(t.codeSent)).toBeInTheDocument();
    expect(screen.queryByText(t.noInvite)).toBeNull();
    expect(screen.queryByRole('link', { name: t.joinWaitlist })).toBeNull();
  });

  it('without email sign-in, offers only GitHub and Google, still with the terms', async () => {
    stubApi({
      [METHODS]: {
        status: 200,
        body: { email: false, google: true, github: true, signup: 'open' },
      },
    });
    render(<SignInForm next="/" initialEmail="" initialError={null} />);
    expect(await screen.findByRole('button', { name: t.continueWith.github })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.continueWith.google })).toBeInTheDocument();
    expect(screen.queryByLabelText(t.emailLabel)).toBeNull();
    expect(screen.queryByText(t.or)).toBeNull();
    expect(screen.getByRole('link', { name: t.termsLink })).toBeInTheDocument();
  });

  it('says so when no way to sign in is set up', async () => {
    stubApi({ [METHODS]: { status: 200, body: { email: false, google: false, github: false } } });
    render(<SignInForm next="/" initialEmail="" initialError={null} />);
    expect(await screen.findByText(t.noMethods)).toBeInTheDocument();
  });

  it('links the terms and privacy policy before anyone signs in', async () => {
    stubApi({ [METHODS]: { status: 200, body: { email: true, google: false, github: false } } });
    render(<SignInForm next="/" initialEmail="" initialError={null} />);
    expect(screen.getByRole('link', { name: t.termsLink })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: t.privacyLink })).toHaveAttribute('href', '/privacy');
  });

  it('says honestly when sending the code turns out to be unavailable', async () => {
    stubApi({
      [METHODS]: { status: 200, body: { email: true, google: false, github: false } },
      [SEND]: { status: 503, body: { code: 'EMAIL_UNAVAILABLE' } },
    });
    render(<SignInForm next="/" initialEmail="ana@example.com" initialError={null} />);
    await userEvent.click(screen.getByRole('button', { name: t.sendCode }));
    expect(await screen.findByText(t.errors.email_unavailable)).toBeInTheDocument();
  });

  it('offers Google or GitHub only when they are set up', async () => {
    stubApi({ [METHODS]: { status: 200, body: { email: true, google: true, github: false } } });
    render(<SignInForm next="/" initialEmail="" initialError={null} />);
    expect(await screen.findByRole('button', { name: t.continueWith.google })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.continueWith.github })).toBeNull();
  });

  it('explains that an invite is needed when a provider sign-in came back without one', () => {
    stubApi({ [METHODS]: { status: 200, body: { email: true, google: true, github: false } } });
    render(<SignInForm next="/" initialEmail="" initialError="INVITE_REQUIRED" />);
    expect(screen.getByText(t.errors.invite_required)).toBeInTheDocument();
  });
});
