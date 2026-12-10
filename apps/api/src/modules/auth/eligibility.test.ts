import { describe, expect, it } from 'vitest';
import { decideEligibility } from './eligibility';

const now = new Date('2026-12-02T12:00:00Z');
const pending = {
  acceptedAt: null,
  revokedAt: null,
  expiresAt: new Date('2026-12-20T12:00:00Z'),
};
const earlier = new Date('2026-11-20T12:00:00Z');

describe('decideEligibility', () => {
  it('lets an admin in without an invite, however the address is spelled', () => {
    expect(
      decideEligibility({
        email: ' Admin@Omniop.TEST ',
        adminEmails: ['admin@omniop.test'],
        invites: [],
        now,
      }),
    ).toBe(true);
  });

  it('lets a pending invite in', () => {
    expect(
      decideEligibility({ email: 'ana@example.com', adminEmails: [], invites: [pending], now }),
    ).toBe(true);
  });

  it.each([
    ['accepted', { ...pending, acceptedAt: earlier }],
    ['revoked', { ...pending, revokedAt: earlier }],
    ['expired', { ...pending, expiresAt: now }],
  ])('does not let a %s invite in', (_, invite) => {
    expect(
      decideEligibility({ email: 'ana@example.com', adminEmails: [], invites: [invite], now }),
    ).toBe(false);
  });

  it('needs an invite when nothing matches', () => {
    expect(decideEligibility({ email: 'ana@example.com', adminEmails: [], invites: [], now })).toBe(
      false,
    );
  });

  it('lets anyone in when sign-up is open', () => {
    expect(
      decideEligibility({
        email: 'new@example.com',
        adminEmails: [],
        invites: [],
        now,
        open: true,
      }),
    ).toBe(true);
  });
});
