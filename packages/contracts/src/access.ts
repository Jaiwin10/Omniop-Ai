import { z } from 'zod';
import { EmailSchema } from './email';

export const WaitlistRequest = z.object({
  email: EmailSchema,
  note: z.string().trim().max(500).optional(),
});
export type WaitlistRequest = z.infer<typeof WaitlistRequest>;

/** The same answer whether the address was new or already listed (no enumeration). */
export const WaitlistAccepted = z.object({ status: z.literal('received') });

export const InviteCreateRequest = z.object({ email: EmailSchema });

export const InviteStatus = z.enum(['pending', 'accepted', 'revoked', 'expired']);
export type InviteStatus = z.infer<typeof InviteStatus>;

export const InviteView = z.object({
  id: z.uuid(),
  email: z.string(),
  status: InviteStatus,
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});
export type InviteView = z.infer<typeof InviteView>;

/** After inviting: whether the invite email actually went out, so the admin can follow up. */
export const InviteCreated = InviteView.extend({ emailSent: z.boolean() });
export type InviteCreated = z.infer<typeof InviteCreated>;

export const InviteList = z.object({ invites: z.array(InviteView) });

export const WaitlistEntryView = z.object({
  id: z.uuid(),
  email: z.string(),
  note: z.string().nullable(),
  createdAt: z.iso.datetime(),
  invitedAt: z.iso.datetime().nullable(),
});
export type WaitlistEntryView = z.infer<typeof WaitlistEntryView>;

export const WaitlistList = z.object({ entries: z.array(WaitlistEntryView) });
