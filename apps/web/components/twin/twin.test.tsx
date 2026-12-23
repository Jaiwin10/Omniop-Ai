import { type BlueprintView, startingTwin, type TwinView } from '@omniop/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { TwinSection } from './section';

const t = en.twin;
const ID = '6f1c2d1e-0000-4000-8000-0000000000f1';
const PATH = `/api/v1/projects/${ID}/twin`;
const option = (n: number, title: string, providerId: string, inputPerM: string) => ({
  id: `6f1c2d1e-0000-4000-8000-0000000000b${n}`,
  profiles: ['cheapest' as const],
  title,
  criterion: 'Lowest cost.',
  choices: [
    {
      componentId: 'chat',
      capability: 'chat_assistant' as const,
      componentName: 'Chat assistant',
      verdict: 'ai_needed' as const,
      kind: 'model' as const,
      model: {
        offeringId: `6f1c2d1e-0000-4000-8000-0000000000a${n}`,
        providerId,
        modelKey: title.toLowerCase(),
        displayName: title,
        inputPerM,
        outputPerM: '2',
        stale: false,
      },
      why: 'Because.',
      callsPerMonth: 20_000,
      tokensInPerCall: 1000,
      tokensOutPerCall: 500,
      monthlyUsd: '30.000000000',
    },
    {
      componentId: 'voice',
      capability: 'text_to_speech' as const,
      componentName: 'Spoken replies',
      verdict: 'ai_needed' as const,
      kind: 'gap' as const,
      model: null,
      why: 'No price.',
      callsPerMonth: null,
      tokensInPerCall: null,
      tokensOutPerCall: null,
      monthlyUsd: null,
    },
  ],
  monthlyUsd: '30.000000000',
  rangeUsd: { low: '15.000000000', high: '60.000000000' },
  notes: [],
  graph: { nodes: [], edges: [] },
});
const view = {
  generation: 1,
  briefVersion: 1,
  briefChanged: false,
  createdAt: '2026-12-03T10:00:00.000Z',
  assumptions: [
    { id: 'monthlyUsers', label: 'People per month', value: '1000', origin: 'assumed' },
  ],
  options: [option(1, 'Small', 'google', '0.5'), option(2, 'Large', 'openai', '1')],
} as unknown as BlueprintView;
const starting: TwinView = {
  inputs: startingTwin({ usesTools: true }),
  saved: false,
  usesPerPerson: 20,
};

afterEach(() => vi.unstubAllGlobals());

async function open(puts = {}) {
  const stub = stubFetch({ [`GET ${PATH}`]: { status: 200, body: starting }, ...puts });
  render(<TwinSection projectId={ID} view={view} />);
  await screen.findByText(t.figures.normal.label);
  return stub;
}
const figure = (label: string) =>
  Number(
    screen
      .getByText(label)
      .parentElement?.querySelector('dd')
      ?.textContent?.replace(/[^\d.]/g, ''),
  );

describe('ChronoTwin on a plan', () => {
  it('starts from the plan and shows how far a bad month can run from it', async () => {
    await open();
    // 20,000 × (1,000 × USD 0.50 + 500 × USD 2) per million.
    expect(screen.getByText(/^Your plan says USD 30\.00 a month\./)).toBeInTheDocument();
    expect(figure(t.figures.normal.label)).toBeGreaterThan(30);
    expect(figure(t.figures.bad.label)).toBeGreaterThan(figure(t.figures.normal.label));
    expect(figure(t.figures.veryBad.label)).toBeGreaterThan(figure(t.figures.bad.label));
    expect(screen.getByRole('img', { name: /^Chart of simulated months/ })).toBeInTheDocument();
    // What it cannot know, it says.
    expect(screen.getByText(t.leftOut(['Spoken replies']))).toBeInTheDocument();
    expect(screen.getByText(t.notes[0] as string)).toBeInTheDocument();
  });

  it('brings a bad month down as limits are switched on, and saves them', async () => {
    const saved = { ...starting, saved: true };
    const { calls } = await open({ [`PUT ${PATH}`]: { status: 200, body: saved } });
    const before = figure(t.figures.bad.label);
    await userEvent.click(screen.getByRole('checkbox', { name: /to finish one use/ }));
    await vi.waitFor(() => expect(figure(t.figures.bad.label)).toBeLessThan(before));
    const field = screen.getByLabelText(t.limits.guards.maxSteps.field);
    await userEvent.clear(field);
    await userEvent.type(field, '2');
    expect(screen.getByText('At most 2 AI calls to finish one use')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(t.limits.cap('USD')), '40');
    expect(await screen.findByText(/months reach this|simulated months reaches/)).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: t.save }));
    expect(await screen.findByText(t.saved)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({
      guards: { maxSteps: 2, monthlyCapUsd: 40 },
    });
  });

  it('follows the behaviours, and never lets a bad month be better than a usual one', async () => {
    await open();
    const before = figure(t.figures.normal.label);
    const group = screen.getByRole('group', {
      name: new RegExp(t.behaviour.factors.messages.label),
      hidden: true,
    });
    const usual = within(group).getByLabelText(t.behaviour.usual);
    await userEvent.clear(usual);
    await userEvent.type(usual, '40');
    expect(within(group).getByLabelText(t.behaviour.worst)).toHaveValue('40');
    await vi.waitFor(() => expect(figure(t.figures.normal.label)).toBeGreaterThan(before));
    // An unusable value is not passed on, and the last good one comes back.
    await userEvent.clear(usual);
    await userEvent.type(usual, 'x');
    await userEvent.tab();
    expect(usual).toHaveValue('40');
  });

  it('checks the busiest minute against typed limits and names a backup', async () => {
    await open();
    expect(screen.getByText(t.traffic.status.unknown())).toBeInTheDocument();
    const calls = screen.getByLabelText(t.traffic.fields.requestsPerMinute);
    await userEvent.type(calls, '1');
    expect(await screen.findByText(/^Not enough: about \d+% of calls/)).toBeInTheDocument();
    await userEvent.type(calls, '0000');
    expect(await screen.findByText(/^Enough, even in the busiest minute\./)).toBeInTheDocument();
    expect(screen.getByText(/^Backup for chat assistant: Large from OpenAI/)).toBeInTheDocument();
  });

  it('says so when it cannot be loaded or saved', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: t.save }));
    expect(await screen.findByText(t.saveFailed)).toBeInTheDocument();
  });
});
