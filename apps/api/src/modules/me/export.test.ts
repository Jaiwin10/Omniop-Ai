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
  accessKeys: [
    {
      name: 'Claude Code',
      createdAt: at('2026-12-01T10:30:00Z'),
      lastUsedAt: at('2026-12-01T11:00:00Z'),
      revokedAt: null,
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
      providerKeys: [],
      conversations: [
        {
          id: '6f1c2d1e-0000-4000-8000-000000000003',
          title: 'Tutoring costs',
          createdAt: at('2026-12-01T13:00:00Z'),
          messages: [
            {
              role: 'user',
              content: 'What would tutoring cost?',
              status: 'complete',
              model: null,
              createdAt: at('2026-12-01T13:00:00Z'),
              feedback: null,
            },
            {
              role: 'assistant',
              content: 'It depends on…',
              status: 'complete',
              model: 'google/gemini-3.5-flash-lite',
              createdAt: at('2026-12-01T13:00:02Z'),
              feedback: { rating: 'up', comment: null },
            },
          ],
        },
      ],
      projects: [
        {
          id: '6f1c2d1e-0000-4000-8000-000000000004',
          title: 'Tutoring marketplace',
          description: 'A tutoring marketplace',
          status: 'draft',
          createdAt: at('2026-12-01T14:00:00Z'),
          briefs: [
            {
              version: 1,
              source: 'extracted',
              brief: { summary: 'A tutoring marketplace' },
              createdAt: at('2026-12-01T14:00:00Z'),
            },
          ],
          economics: null,
          proofSet: null,
          proofRuns: [],
          counterSessions: [],
          watch: null,
          handoffs: [],
          architectures: [],
        },
      ],
    },
  ],
  aiUsage: [
    {
      createdAt: at('2026-12-01T13:00:00Z'),
      workflow: 'chat',
      model: 'google/gemini-3.5-flash-lite',
      usd: '0.000123000',
      inputTokens: 120,
      outputTokens: 40,
    },
  ],
  privacy: { usageLearning: true },
  consentEvents: [{ granted: true, createdAt: at('2026-12-01T12:00:00Z') }],
  waitlist: { createdAt: at('2026-10-30T09:00:00Z'), note: 'Tutoring' },
  feedback: [],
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
    expect(document.workspaces[0]?.conversations[0]).toMatchObject({
      title: 'Tutoring costs',
      createdAt: '2026-12-01T13:00:00.000Z',
      messages: [
        { role: 'user', content: 'What would tutoring cost?' },
        { role: 'assistant', feedback: { rating: 'up' } },
      ],
    });
    expect(document.aiUsage).toEqual([
      {
        at: '2026-12-01T13:00:00.000Z',
        workflow: 'chat',
        model: 'google/gemini-3.5-flash-lite',
        usd: '0.000123000',
        inputTokens: 120,
        outputTokens: 40,
      },
    ]);
    expect(document.sessions).toHaveLength(1);
    expect(document.accessKeys).toEqual([
      {
        name: 'Claude Code',
        createdAt: '2026-12-01T10:30:00.000Z',
        lastUsedAt: '2026-12-01T11:00:00.000Z',
        revokedAt: null,
      },
    ]);
    expect(document.invites).toHaveLength(1);
  });

  it('has no field that could hold a secret', () => {
    // Token *counts* of AI calls are usage figures, not credentials.
    const counts = ['inputTokens', 'outputTokens'];
    const suspicious = keysOf(buildExport(records, now)).filter(
      (key) => /token|password|secret|otp|^value$/i.test(key) && !counts.includes(key),
    );
    expect(suspicious).toEqual([]);
  });
});
