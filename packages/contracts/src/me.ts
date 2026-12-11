import { z } from 'zod';

export const PrivacySettings = z.object({ usageLearning: z.boolean() });
export type PrivacySettings = z.infer<typeof PrivacySettings>;

export const MeResponse = z.object({
  user: z.object({ id: z.uuid(), email: z.string(), name: z.string() }),
  workspace: z.object({ id: z.uuid(), name: z.string() }),
  isAdmin: z.boolean(),
  privacy: PrivacySettings,
});
export type MeResponse = z.infer<typeof MeResponse>;

/** The answer to "who is viewing?": a public question whose answer may be nobody. */
export const ViewerResponse = z.object({ viewer: MeResponse.nullable() });
export type ViewerResponse = z.infer<typeof ViewerResponse>;

export const PrivacyUpdate = PrivacySettings;

export const DRAFT_MAX_LENGTH = 20_000;
export const DraftKey = z.string().regex(/^[a-z0-9-]{1,40}$/);
export const DraftResponse = z.object({
  key: DraftKey,
  text: z.string(),
  updatedAt: z.iso.datetime().nullable(),
});
export type DraftResponse = z.infer<typeof DraftResponse>;
export const DraftUpdate = z.object({ text: z.string().max(DRAFT_MAX_LENGTH) });

/** One place the person is signed in. Tokens and addresses never leave the server. */
export const SessionSummary = z.object({
  id: z.uuid(),
  /** Plain description such as "Chrome on macOS"; null when the browser did not say. */
  device: z.string().nullable(),
  signedInAt: z.iso.datetime(),
  lastActiveAt: z.iso.datetime(),
  current: z.boolean(),
});
export type SessionSummary = z.infer<typeof SessionSummary>;
export const SessionsResponse = z.object({ sessions: z.array(SessionSummary) });
export type SessionsResponse = z.infer<typeof SessionsResponse>;

/** The most access keys one person can have at once. */
export const ACCESS_KEYS_MAX = 10;

/** A key that lets a person's coding tools use Omniop. The key itself is never sent again. */
export const AccessKeySummary = z.object({
  id: z.uuid(),
  name: z.string(),
  /** The first characters of the key, e.g. "omk_A1b2", to tell keys apart. */
  hint: z.string(),
  createdAt: z.iso.datetime(),
  lastUsedAt: z.iso.datetime().nullable(),
});
export type AccessKeySummary = z.infer<typeof AccessKeySummary>;
export const AccessKeysResponse = z.object({ keys: z.array(AccessKeySummary) });
export type AccessKeysResponse = z.infer<typeof AccessKeysResponse>;
export const CreateAccessKeyRequest = z.object({ name: z.string().trim().min(1).max(60) });
export type CreateAccessKeyRequest = z.infer<typeof CreateAccessKeyRequest>;
/** Returned once, when the key is made: the only time the full key leaves the server. */
export const CreatedAccessKey = z.object({ key: z.string(), accessKey: AccessKeySummary });
export type CreatedAccessKey = z.infer<typeof CreatedAccessKey>;
