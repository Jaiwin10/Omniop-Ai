import { z } from 'zod';

/**
 * One spelling per address: surrounding spaces removed and lower-cased. Nothing else changes:
 * dots and +tags are real, distinct parts of many addresses.
 */
export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

/** A valid email address of at most 254 characters; the parsed value is normalized. */
export const EmailSchema = z.string().transform(normalizeEmail).pipe(z.email().max(254));
