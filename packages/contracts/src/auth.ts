import { z } from 'zod';

/** Which ways of signing in work right now; the sign-in page shows only these. */
export const SignInMethods = z.object({
  email: z.boolean(),
  google: z.boolean(),
  github: z.boolean(),
  /** invite: only invited people and admins can create an account; open: anyone can. */
  signup: z.enum(['invite', 'open']).default('invite'),
});
export type SignInMethods = z.infer<typeof SignInMethods>;

/**
 * Codes our own routes put in ApiErrorBody. Better Auth's endpoints answer with their own body
 * and upper-case codes (e.g. EMAIL_UNAVAILABLE); clients compare codes case-insensitively.
 */
export const ERROR_CODES = [
  'unauthorized',
  'forbidden',
  'forbidden_origin',
  'email_unavailable',
  'invite_required',
  'session_not_fresh',
  'confirmation_mismatch',
  'invite_already_used',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
