import { ExportDocument } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import { buildExport, type ExportRecords } from './export';

const at = (iso: string) => new Date(iso);
const records: ExportRecords = {
  user: {
    id: '6f1c2d1e-0000-4000-8000-000000000001',
    email: 'ana@example.com',
    name: 'Ana',
    createdAt: at('2026-11-01T10:00:00Z'),
  },
  accounts: [{ providerId: 'google', createdAt: at('2026-11-02T10:00:00Z') }],
  sessions: [
    {
      createdAt: at('2026-12-01T10:00:00Z'),
      expiresAt: at('2026-12-31T10:00:00Z'),
      userAgent: 'Mozilla/5.0',
      ipAddress: '203.0.113.7',
    },
  ],
  workspaces: [
    {
      id: '6f1c2d1e-0000-4000-8000-000000000002',
      name: 'Personal',
      role: 'owner',
      drafts: [
        { key: 'welcome', text: 'A tutoring marketplace', updatedAt: at('2026-12-01T11:00:00Z') },
      ],
    },
  ],
  privacy: { usageLearning: true },
  consentEvents: [{ granted: true, createdAt: at('2026-12-01T12:00:00Z') }],
  waitlist: { createdAt: at('2026-10-30T09:00:00Z'), note: 'Tutoring' },
  invites: [{ createdAt: at('2026-10-31T09:00:00Z'), acceptedAt: at('2026-11-01T10:00:00Z') }],
};
const now = at('2026-12-02T12:00:00Z');

const keysOf = (value: unknown): string[] =>
  value && typeof value === 'object'
    ? Object.entries(value).flatMap(([key, child]) => [
        ...(Array.isArray(value) ? [] : [key]),
        ...keysOf(child),
      ])
    : [];

describe('buildExport', () => {
  it('gathers every section into the documented format', () => {
    const document = ExportDocument.parse(buildExport(records, now));
    expect(document).toMatchObject({
      format: 'omniop-export/1',
      exportedAt: '2026-12-02T12:00:00.000Z',
      account: { email: 'ana@example.com', name: 'Ana' },
      signInMethods: [{ provider: 'google' }],
      privacy: {
        usageLearning: true,
        history: [{ granted: true, at: '2026-12-01T12:00:00.000Z' }],
      },
      waitlist: { note: 'Tutoring' },
    });
    expect(document.workspaces[0]?.drafts[0]?.text).toBe('A tutoring marketplace');
    expect(document.sessions).toHaveLength(1);
    expect(document.invites).toHaveLength(1);
  });

  it('has no field that could hold a secret', () => {
    const suspicious = keysOf(buildExport(records, now)).filter((key) =>
      /token|password|secret|otp|^value$/i.test(key),
    );
    expect(suspicious).toEqual([]);
  });
});
