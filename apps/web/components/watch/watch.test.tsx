import type { BlueprintView, WatchView } from '@omniop/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { StackWatch } from './watch';

const t = en.watch;
const PROJECT = '6f1c2d1e-0000-4000-8000-0000000000f1';
const A1 = '6f1c2d1e-0000-4000-8000-0000000000b1';
const A2 = '6f1c2d1e-0000-4000-8000-0000000000b2';
const OFFERING = '6f1c2d1e-0000-4000-8000-000000000001';
const path = `/api/v1/projects/${PROJECT}/watch`;
const option = (id: string, title: string) =>
  ({
    id,
    title,
    profiles: ['cheapest'],
    criterion: '',
    choices: [],
    monthlyUsd: '0.000000000',
    rangeUsd: { low: '0.000000000', high: '0.000000000' },
    notes: [],
    graph: { nodes: [], edges: [] },
  }) as BlueprintView['options'][number];
const blueprint = {
  generation: 1,
  briefVersion: 1,
  briefChanged: false,
  createdAt: '2026-12-10T10:00:00.000Z',
  assumptions: [],
  options: [option(A1, 'Cheapest working'), option(A2, 'Most capable on paper')],
} as BlueprintView;
const watching = (alerts: WatchView['alerts'] = []): WatchView => ({
  architectureId: A1,
  optionTitle: 'Cheapest working',
  watchedAt: '2026-12-02T10:00:00.000Z',
  checkedAt: '2026-12-10T06:00:00.000Z',
  impact: { beforeUsd: '32.000000000', afterUsd: '42.000000000', parts: [] },
  alerts,
});
const priceUp: WatchView['alerts'][number] = {
  id: '6f1c2d1e-0000-4000-8000-0000000000a1',
  change: {
    key: 'k1',
    kind: 'price_up',
    offeringId: OFFERING,
    displayName: 'Claude Sonnet 4.6',
    field: 'input',
    before: '3',
    after: '4',
  },
  components: ['Summaries'],
  stillWorks: true,
  todayPick: {
    displayName: 'DeepSeek Chat',
    providerId: 'deepseek',
    modelKey: 'deepseek-chat',
    monthlyUsd: '12.000000000',
  },
  createdAt: '2026-12-05T06:00:00.000Z',
  resolvedAt: null,
};

afterEach(() => vi.unstubAllGlobals());

describe('StackWatch', () => {
  it('offers to watch an option, and watches the one chosen', async () => {
    const api = stubFetch({
      [`GET ${path}`]: { status: 404 },
      [`PUT ${path}`]: { status: 200, body: watching() },
    });
    render(<StackWatch projectId={PROJECT} view={blueprint} />);
    await userEvent.selectOptions(await screen.findByLabelText(t.choose), A2);
    await userEvent.click(screen.getByRole('button', { name: t.start }));
    expect(api.calls.find((c) => c.method === 'PUT')?.body).toEqual({ architectureId: A2 });
    expect(await screen.findByText(t.noChanges)).toBeTruthy();
  });

  it("explains a change in plain words with what it touches, cost and today's pick", async () => {
    stubFetch({ [`GET ${path}`]: { status: 200, body: watching([priceUp]) } });
    render(<StackWatch projectId={PROJECT} view={blueprint} />);
    expect(await screen.findByText(t.describe(priceUp.change))).toBeTruthy();
    expect(screen.getByText(t.affects(['Summaries']))).toBeTruthy();
    expect(screen.getByText(t.stillWorks)).toBeTruthy();
    expect(screen.getByText(t.todayPick('DeepSeek Chat', 'USD 12.00'))).toBeTruthy();
    expect(screen.getByText(t.cost('USD 32.00', 'USD 42.00'))).toBeTruthy();
    expect(screen.getByRole('link', { name: t.tryInProofLab })).toBeTruthy();
  });

  it('keeps the new prices, and lists resolved changes as earlier ones', async () => {
    const resolved = { ...priceUp, resolvedAt: '2026-12-06T06:00:00.000Z' };
    const api = stubFetch({
      [`GET ${path}`]: { status: 200, body: watching([priceUp]) },
      [`POST ${path}/keep`]: { status: 200, body: watching([resolved]) },
    });
    render(<StackWatch projectId={PROJECT} view={blueprint} />);
    await userEvent.click(await screen.findByRole('button', { name: t.keep }));
    expect(api.calls.some((c) => c.method === 'POST' && c.path.endsWith('/keep'))).toBe(true);
    expect(await screen.findByText(t.noChanges)).toBeTruthy();
    expect(screen.getByText(t.earlier)).toBeTruthy();
  });
});
