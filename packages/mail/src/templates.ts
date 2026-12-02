import { BRAND } from '@omniop/brand';
import type { MailMessage } from './mailer';

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const { background, surface, foreground, accentText } = BRAND.light;
const FONT = "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

/** A plain, light layout every email client renders; no images, no tracking. */
function layout(body: string): string {
  return (
    `<!doctype html><html><body style="margin:0;padding:32px 16px;background:${background};font-family:${FONT};color:${foreground}">` +
    `<div style="max-width:480px;margin:0 auto;padding:32px;background:${surface};border-radius:16px">` +
    `<p style="margin:0 0 24px;font-size:20px;font-weight:600;letter-spacing:-0.04em">omniop</p>` +
    `${body}</div></body></html>`
  );
}

const paragraph = (html: string) =>
  `<p style="margin:0 0 16px;font-size:16px;line-height:1.55">${html}</p>`;

export function signInCodeEmail(input: {
  to: string;
  code: string;
  expiresInMinutes: number;
}): MailMessage {
  const lifetime = `${input.expiresInMinutes} minutes`;
  return {
    to: input.to,
    tag: 'sign-in-code',
    subject: 'Your Omniop sign-in code',
    text:
      `Your sign-in code is ${input.code}.\n\n` +
      `It works for ${lifetime}. If you didn't ask for it, you can ignore this email: ` +
      'nobody can sign in without the code.\n\nOmniop',
    html: layout(
      paragraph('Your sign-in code:') +
        `<p style="margin:0 0 24px;font-family:ui-monospace,Menlo,monospace;font-size:32px;letter-spacing:0.2em">${escapeHtml(input.code)}</p>` +
        paragraph(
          `It works for ${lifetime}. If you didn't ask for it, you can ignore this email: nobody can sign in without the code.`,
        ),
    ),
  };
}

export function inviteEmail(input: { to: string; signInUrl: string }): MailMessage {
  const url = escapeHtml(input.signInUrl);
  return {
    to: input.to,
    tag: 'invite',
    subject: "You're invited to Omniop",
    text:
      "You're invited to Omniop's private beta.\n\n" +
      'Omniop helps you work out how to build your product with AI: what to use, and what it will cost to run.\n\n' +
      `Sign in with this email address (${input.to}) here:\n${input.signInUrl}\n\nOmniop`,
    html: layout(
      paragraph("You're invited to Omniop's private beta.") +
        paragraph(
          'Omniop helps you work out how to build your product with AI: what to use, and what it will cost to run.',
        ) +
        paragraph(`Sign in with this email address: <strong>${escapeHtml(input.to)}</strong>`) +
        `<p style="margin:0"><a href="${url}" style="color:${accentText};font-weight:600">Sign in to Omniop</a></p>`,
    ),
  };
}

export function waitlistConfirmationEmail(input: { to: string }): MailMessage {
  return {
    to: input.to,
    tag: 'waitlist-confirmation',
    subject: "You're on the Omniop waitlist",
    text:
      'Thanks for joining the Omniop waitlist.\n\n' +
      `We'll email ${input.to} when there's a spot in the private beta, ` +
      "and we won't use your address for anything else.\n\nOmniop",
    html: layout(
      paragraph('Thanks for joining the Omniop waitlist.') +
        paragraph(
          `We'll email <strong>${escapeHtml(input.to)}</strong> when there's a spot in the private beta, and we won't use your address for anything else.`,
        ),
    ),
  };
}
