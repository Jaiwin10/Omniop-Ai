import { describe, expect, it } from 'vitest';
import { inviteStatus } from './invites';

const now = new Date('2026-12-02T12:00:00Z');
const future = new Date('2026-12-30T12:00:00Z');
const past = new Date('2026-11-30T12:00:00Z');

describe('inviteStatus', () => {
  it.each([
    ['pending', 'open and in date', { acceptedAt: null, revokedAt: null, expiresAt: future }],
    [
      'accepted',
      'used, even if now out of date',
      { acceptedAt: past, revokedAt: null, expiresAt: past },
    ],
    [
      'accepted',
      'used, even if revoked later',
      { acceptedAt: past, revokedAt: now, expiresAt: future },
    ],
    [
      'revoked',
      'revoked, even if out of date',
      { acceptedAt: null, revokedAt: past, expiresAt: past },
    ],
    ['expired', 'open but out of date', { acceptedAt: null, revokedAt: null, expiresAt: now }],
  ])('is %s when %s', (status, _, invite) => {
    expect(inviteStatus(invite, now)).toBe(status);
  });
});
