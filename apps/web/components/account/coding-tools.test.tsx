import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { CodingTools, setupFor } from './coding-tools';

const t = en.account.codingTools;
afterEach(() => vi.unstubAllGlobals());

const key = 'omk_A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U1v';
const summary = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Claude Code',
  hint: 'omk_A1b2',
  createdAt: '2026-12-01T10:00:00.000Z',
  lastUsedAt: null,
};

describe('setupFor', () => {
  it('fills in this site and the key for each tool', () => {
    const setup = setupFor('https://omniop.example', key);
    expect(setup.url).toBe('https://omniop.example/api/v1/mcp');
    expect(setup.claudeCode).toBe(
      `claude mcp add --transport http --scope user omniop https://omniop.example/api/v1/mcp --header "Authorization: Bearer ${key}"`,
    );
    expect(JSON.parse(setup.cursor)).toEqual({
      mcpServers: {
        omniop: {
          url: 'https://omniop.example/api/v1/mcp',
          headers: { Authorization: `Bearer ${key}` },
        },
      },
    });
  });
});

describe('CodingTools', () => {
  it('makes a key, shows it once with setup steps, then lists it by its hint only', async () => {
    const { calls } = stubFetch({
      'GET /api/v1/me/access-keys': { status: 200, body: { keys: [] } },
      'POST /api/v1/me/access-keys': { status: 201, body: { key, accessKey: summary } },
    });
    render(<CodingTools />);
    expect(await screen.findByText(t.none)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.make }));
    expect(await screen.findByRole('status')).toHaveTextContent(t.showOnce);
    expect(calls.at(-1)).toMatchObject({ method: 'POST', body: { name: 'Claude Code' } });
    expect(screen.getByText(/claude mcp add --transport http/)).toHaveTextContent(key);
    expect(screen.getByText(`${summary.hint}…`)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: t.done }));
    expect(screen.queryByText(new RegExp(key))).toBeNull();
    expect(screen.getByText(/never used/)).toBeInTheDocument();
  });

  it('revokes a key', async () => {
    const { calls } = stubFetch({
      'GET /api/v1/me/access-keys': { status: 200, body: { keys: [summary] } },
      [`DELETE /api/v1/me/access-keys/${summary.id}`]: { status: 204 },
    });
    render(<CodingTools />);
    await userEvent.click(
      await screen.findByRole('button', { name: t.revokeLabel('Claude Code') }),
    );
    await waitFor(() => expect(screen.getByText(t.none)).toBeInTheDocument());
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE' });
  });

  it("explains the server's refusal, such as too many keys", async () => {
    stubFetch({
      'GET /api/v1/me/access-keys': { status: 200, body: { keys: [] } },
      'POST /api/v1/me/access-keys': {
        status: 409,
        body: { error: { code: 'too_many_keys', message: 'Revoke one first.', requestId: 'r' } },
      },
    });
    render(<CodingTools />);
    await userEvent.click(await screen.findByRole('button', { name: t.make }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Revoke one first.');
  });
});
