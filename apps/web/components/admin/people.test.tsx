import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { PeoplePanel } from './people';
import { SystemPanel } from './system';

const t = en.admin;
const ID = '6f1c2d1e-0000-4000-8000-0000000000c1';
const person = (extra = {}) => ({
  id: ID,
  email: 'ana@example.test',
  name: 'Ana',
  joinedAt: '2026-12-01T10:00:00.000Z',
  lastActiveAt: '2026-12-09T10:00:00.000Z',
  projects: 2,
  aiUsdThisMonth: '0.250000000',
  suspended: false,
  isAdmin: false,
  plan: 'Private beta',
  ...extra,
});

afterEach(() => vi.unstubAllGlobals());

describe('PeoplePanel', () => {
  it('lists people with usage and suspends after confirming', async () => {
    const api = stubFetch({
      'GET /api/v1/admin/people': {
        status: 200,
        body: {
          people: [
            person(),
            person({
              id: '6f1c2d1e-0000-4000-8000-0000000000c2',
              email: 'admin@omniop.test',
              isAdmin: true,
            }),
          ],
        },
      },
      [`POST /api/v1/admin/people/${ID}/suspend`]: { status: 200, body: { suspended: true } },
    });
    vi.stubGlobal('confirm', () => true);
    render(<PeoplePanel />);
    const row = (await screen.findByText('ana@example.test')).closest('tr') as HTMLElement;
    expect(row.textContent).toContain('USD 0.25');
    expect(row.textContent).toContain('2');
    await userEvent.click(
      within(row).getByRole('button', { name: t.people.suspend('ana@example.test') }),
    );
    expect(api.calls.some((c) => c.method === 'POST' && c.path.endsWith('/suspend'))).toBe(true);
    expect(await within(row).findByText(t.people.suspended)).toBeTruthy();
    const adminRow = screen.getByText('admin@omniop.test').closest('tr') as HTMLElement;
    expect(within(adminRow).queryByRole('button')).toBeNull();
  });
});

describe('SystemPanel', () => {
  it('shows health, data freshness and request counts', async () => {
    stubFetch({
      'GET /api/v1/admin/system': {
        status: 200,
        body: {
          version: '0.0.0',
          uptimeSeconds: 3600,
          database: 'ok',
          registry: [
            {
              source: 'models-dev',
              status: 'succeeded',
              startedAt: '2026-12-10T03:00:00.000Z',
              finishedAt: '2026-12-10T03:01:00.000Z',
            },
          ],
          watchCheckedAt: '2026-12-10T03:02:00.000Z',
          proofRunsRunning: 0,
          openFeedback: 3,
          aiUsdThisMonth: '0.060000000',
          checks: {
            database: { status: 'pass', latencyMs: 2 },
            vectorExtension: { status: 'pass', latencyMs: 3, detail: '0.8.0' },
          },
          keyVault: 'missing',
          requests: [
            {
              route: 'GET /v1/projects/:id',
              count: 12,
              clientErrors: 1,
              serverErrors: 0,
              p95Ms: 42,
            },
          ],
        },
      },
    });
    render(<SystemPanel />);
    expect(await screen.findByText(t.system.databaseOk)).toBeTruthy();
    expect(screen.getByText(/models-dev/)).toBeTruthy();
    expect(screen.getByText(t.system.openFeedback(3))).toBeTruthy();
    const row = screen.getByText('GET /v1/projects/:id').closest('tr') as HTMLElement;
    expect(row.textContent).toContain('42 ms');
    expect(screen.getByText(t.system.check('vectorExtension', true, '0.8.0'))).toBeTruthy();
    expect(screen.getByText(t.system.keyVaultMissing)).toBeTruthy();
  });
});
