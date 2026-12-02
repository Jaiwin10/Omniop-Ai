import { describe, expect, it } from 'vitest';
import { inviteEmail, signInCodeEmail, waitlistConfirmationEmail } from './index';

const links = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
const SIGN_IN_URL = 'https://omniop.test/sign-in?email=ana%40example.com';

describe('sign-in code email', () => {
  const email = signInCodeEmail({ to: 'ana@example.com', code: '482913', expiresInMinutes: 5 });

  it('carries the code and its lifetime in the body, never in the subject', () => {
    expect(email).toMatchObject({
      to: 'ana@example.com',
      tag: 'sign-in-code',
      subject: 'Your Omniop sign-in code',
    });
    expect(email.text).toContain('482913');
    expect(email.text).toContain('5 minutes');
    expect(email.html).toContain('482913');
    expect(email.subject).not.toContain('482913');
  });
});

describe('invite email', () => {
  it('names the invited address and links only to the sign-in page', () => {
    const email = inviteEmail({ to: 'ana@example.com', signInUrl: SIGN_IN_URL });
    expect(email).toMatchObject({ tag: 'invite', subject: "You're invited to Omniop" });
    expect(email.text).toContain('ana@example.com');
    expect(email.text).toContain(SIGN_IN_URL);
    expect(links(email.html)).toEqual([SIGN_IN_URL]);
  });
});

describe('waitlist confirmation email', () => {
  it('confirms the address it will write to', () => {
    const email = waitlistConfirmationEmail({ to: 'ana@example.com' });
    expect(email).toMatchObject({
      tag: 'waitlist-confirmation',
      subject: "You're on the Omniop waitlist",
    });
    expect(email.text).toContain('ana@example.com');
  });
});

describe('every template', () => {
  const all = [
    signInCodeEmail({ to: 'ana@example.com', code: '482913', expiresInMinutes: 5 }),
    inviteEmail({ to: 'ana@example.com', signInUrl: SIGN_IN_URL }),
    waitlistConfirmationEmail({ to: 'ana@example.com' }),
  ];

  it('escapes HTML that arrives in its inputs', () => {
    const invite = inviteEmail({ to: 'a<b>@example.com', signInUrl: `${SIGN_IN_URL}&x="1"` });
    expect(invite.html).not.toContain('<b>');
    expect(invite.html).toContain('a&lt;b&gt;@example.com');
    expect(invite.html).not.toContain('x="1"');
  });

  it('contains no images and no tracking', () => {
    for (const email of all) expect(email.html).not.toMatch(/<img|pixel|utm_|track/i);
  });
});
