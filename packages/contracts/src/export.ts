import { z } from 'zod';

const timestamp = z.iso.datetime();

/** Everything Omniop stores about a person, as they download it. Never tokens or secrets. */
export const ExportDocument = z.object({
  format: z.literal('omniop-export/1'),
  exportedAt: timestamp,
  account: z.object({ id: z.uuid(), email: z.string(), name: z.string(), createdAt: timestamp }),
  signInMethods: z.array(z.object({ provider: z.string(), linkedAt: timestamp })),
  sessions: z.array(
    z.object({
      createdAt: timestamp,
      expiresAt: timestamp,
      userAgent: z.string().nullable(),
      ipAddress: z.string().nullable(),
    }),
  ),
  workspaces: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      role: z.string(),
      drafts: z.array(z.object({ key: z.string(), text: z.string(), updatedAt: timestamp })),
    }),
  ),
  privacy: z.object({
    usageLearning: z.boolean(),
    history: z.array(z.object({ granted: z.boolean(), at: timestamp })),
  }),
  waitlist: z.object({ joinedAt: timestamp, note: z.string().nullable() }).nullable(),
  invites: z.array(z.object({ createdAt: timestamp, acceptedAt: timestamp.nullable() })),
});
export type ExportDocument = z.infer<typeof ExportDocument>;

export const DeleteAccountRequest = z.object({ confirmEmail: z.string().max(254) });
