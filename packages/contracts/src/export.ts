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
  /** Keys for coding tools: their names and dates, never the keys themselves. */
  accessKeys: z.array(
    z.object({
      name: z.string(),
      createdAt: timestamp,
      lastUsedAt: timestamp.nullable(),
      revokedAt: timestamp.nullable(),
    }),
  ),
  workspaces: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      role: z.string(),
      drafts: z.array(z.object({ key: z.string(), text: z.string(), updatedAt: timestamp })),
      /** Which providers have a key, never the key itself. */
      providerKeys: z.array(
        z.object({ providerId: z.string(), label: z.string(), createdAt: timestamp }),
      ),
      conversations: z.array(
        z.object({
          id: z.uuid(),
          title: z.string(),
          createdAt: timestamp,
          messages: z.array(
            z.object({
              role: z.enum(['user', 'assistant']),
              content: z.string(),
              status: z.string(),
              model: z.string().nullable(),
              createdAt: timestamp,
              feedback: z
                .object({ rating: z.enum(['up', 'down']), comment: z.string().nullable() })
                .nullable(),
            }),
          ),
        }),
      ),
      projects: z.array(
        z.object({
          id: z.uuid(),
          title: z.string(),
          description: z.string(),
          status: z.string(),
          createdAt: timestamp,
          briefs: z.array(
            z.object({
              version: z.number().int(),
              source: z.string(),
              brief: z.unknown(),
              createdAt: timestamp,
            }),
          ),
          /** The project's own business figures, when entered. */
          economics: z.unknown().nullable(),
          proofSet: z.unknown().nullable(),
          /** ProofLab runs with their cases, replies and measurements (never keys). */
          proofRuns: z.array(z.unknown()),
          /** Counter sessions: the questions, answers and notes (models stay in the runs). */
          counterSessions: z.array(z.unknown()),
          /** The watched option's saved facts and the changes raised for it. */
          watch: z.unknown().nullable(),
          /** Approved handoff versions (their frozen decision data). */
          handoffs: z.array(z.unknown()),
          architectures: z.array(
            z.object({
              generation: z.number().int(),
              briefVersion: z.number().int(),
              option: z.unknown(),
              createdAt: timestamp,
            }),
          ),
        }),
      ),
    }),
  ),
  /** What Omniop's AI calls for this person cost (amounts and counts, never content). */
  aiUsage: z.array(
    z.object({
      at: timestamp,
      workflow: z.string(),
      model: z.string(),
      usd: z.string(),
      inputTokens: z.number().int().nullable(),
      outputTokens: z.number().int().nullable(),
    }),
  ),
  privacy: z.object({
    usageLearning: z.boolean(),
    history: z.array(z.object({ granted: z.boolean(), at: timestamp })),
  }),
  waitlist: z.object({ joinedAt: timestamp, note: z.string().nullable() }).nullable(),
  /** Feedback you sent from the app. */
  feedback: z.array(
    z.object({ message: z.string(), page: z.string().nullable(), sentAt: timestamp }),
  ),
  invites: z.array(z.object({ createdAt: timestamp, acceptedAt: timestamp.nullable() })),
});
export type ExportDocument = z.infer<typeof ExportDocument>;

export const DeleteAccountRequest = z.object({ confirmEmail: z.string().max(254) });
