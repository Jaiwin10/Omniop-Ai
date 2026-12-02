import { normalizeEmail } from '@omniop/contracts';
import { apiRequest } from './api';
import { WELCOME_DRAFT_KEY } from './draft';
import { en } from './i18n/en';
import { writeStorage } from './storage';

const AUTH = '/v1/auth';

export const sendSignInCode = (email: string) =>
  apiRequest(`${AUTH}/email-otp/send-verification-otp`, {
    method: 'POST',
    json: { email: normalizeEmail(email), type: 'sign-in' },
  });

export const verifySignInCode = (email: string, code: string) =>
  apiRequest(`${AUTH}/sign-in/email-otp`, {
    method: 'POST',
    json: { email: normalizeEmail(email), otp: code.trim() },
  });

/** Sends the browser to Google or GitHub; it comes back to `next` (or the sign-in page on error). */
export async function startSocialSignIn(provider: 'google' | 'github', next: string) {
  const result = await apiRequest<{ url?: string }>(`${AUTH}/sign-in/social`, {
    method: 'POST',
    json: { provider, callbackURL: next, errorCallbackURL: '/sign-in' },
  });
  if (result.ok && result.data.url) window.location.assign(result.data.url);
  return result;
}

/** Ends the session and forgets the unsent draft on this device (shared computers). */
export async function signOut() {
  await apiRequest(`${AUTH}/sign-out`, { method: 'POST', json: {} });
  writeStorage(WELCOME_DRAFT_KEY, '');
}

/** Plain-language message for a sign-in error code from either our routes or Better Auth. */
export function signInErrorMessage(code: string): string {
  const errors = en.auth.errors;
  switch (code.toLowerCase()) {
    case 'email_unavailable':
      return errors.email_unavailable;
    case 'invite_required':
      return errors.invite_required;
    case 'rate_limited':
    case 'http_429':
      return errors.rate_limited;
    case 'invalid_otp':
    case 'otp_expired':
    case 'too_many_attempts':
      return errors.invalid_code;
    default:
      return errors.generic;
  }
}
