import type { CounterSession, CounterTry } from '@omniop/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../../lib/i18n/en';
import { stubFetch } from '../../../test/fetch-stub';
import { lessonOf, priceRank } from './copy';
import { Counter } from './counter';

const t = en.prooflab.counter;
const PROJECT = '6f1c2d1e-0000-4000-8000-0000000000f2';
const RUN = '6f1c2d1e-0000-4000-8000-0000000000e2';
const base = `/api/v1/projects/${PROJECT}/prooflab/counter`;

const said = (output: string, more: Partial<CounterTry> = {}): CounterTry => ({
  status: 'done',
  output,
  problem: null,
  wrong: false,
  ...more,
});
const session = (more: Partial<CounterSession> = {}): CounterSession => ({
  id: '6f1c2d1e-0000-4000-8000-0000000000a1',
  status: 'open',
  seats: 3,
  turns: [],
  notes: [],
  spentUsd: '0.000000000',
  limitUsd: '1.000000000',
  createdAt: '2026-12-24T10:00:00.000Z',
  reveal: null,
  ...more,
});
const one = {
  text: 'Open on Monday?',
  answers: [[said('Yes!')], [said('We are.')], [said('Closed.')]],
};
const seat = (name: string, first: number, final: number, perAnswerUsd: string) => ({
  providerId: 'openai',
  modelKey: name,
  displayName: name,
  first,
  final,
  perAnswerUsd,
});
const reveal = {
  runId: RUN,
  total: 2,
  winner: 0,
  kept: false,
  seats: [
    seat('Model A', 1, 2, '0.001000000'),
    seat('Model B', 2, 2, '0.010000000'),
    seat('Model C', 0, 1, '0.100000000'),
  ],
};

type Routes = Parameters<typeof stubFetch>[0];
const refused = (status: number, code: string, message = '') => ({
  status,
  body: { error: { code, message, requestId: 'x' } },
});
function show(current: CounterSession | null, more: Routes = {}, keys = ['openai']) {
  const stub = stubFetch({
    [`GET ${base}`]: { status: 200, body: { session: current, keys } },
    [`GET /api/v1/projects/${PROJECT}/prooflab/set`]: { status: 200, body: { taskSet: null } },
    [`GET /api/v1/projects/${PROJECT}/prooflab/choice`]: {
      status: 200,
      body: { preferredModel: null },
    },
    ...more,
  });
  const onDetails = vi.fn();
  render(<Counter projectId={PROJECT} assumptions={[]} prefer={[]} onDetails={onDetails} />);
  return { ...stub, onDetails };
}
const posts = (calls: { method: string; path: string; body: unknown }[], path: string) =>
  calls.filter((c) => c.method === 'POST' && c.path === `${base}${path}`).map((c) => c.body);
const slip = () => screen.findByLabelText(t.slip);

afterEach(() => vi.unstubAllGlobals());

describe('the counter', () => {
  it('opens a round at the first ring and shows what each of them says', async () => {
    const { calls } = show(null, {
      [`POST ${base}`]: { status: 200, body: session() },
      [`POST ${base}/ask`]: { status: 200, body: session({ turns: [one] }) },
    });
    expect(await screen.findByRole('heading', { name: t.title })).toBeTruthy();
    await waitFor(async () => expect(await slip()).toHaveProperty('disabled', false));
    await userEvent.type(await slip(), 'Open on Monday?{Enter}');
    const moss = await screen.findByRole('group', { name: t.says('Moss') });
    expect(await within(moss).findByText('Closed.')).toBeTruthy();
    expect(posts(calls, '/ask')).toEqual([{ text: 'Open on Monday?' }]);
    // Nobody can be hired on one question.
    expect(screen.queryByRole('button', { name: t.finish })).toBeNull();
  });

  it('asks for a key at the first ring, and carries on with the same question once saved', async () => {
    let started = 0;
    const { calls, mock } = show(
      null,
      {
        [`POST ${base}`]: refused(409, 'missing_key'),
        [`POST ${base}/ask`]: { status: 200, body: session({ turns: [one] }) },
        'GET /api/v1/prooflab/keys': { status: 200, body: { canAdd: true, keys: [] } },
        'PUT /api/v1/prooflab/keys/anthropic': {
          status: 200,
          body: { providerId: 'anthropic', label: 'Anthropic key' },
        },
      },
      [],
    );
    const stubbed = mock.getMockImplementation();
    mock.mockImplementation(async (input, init) => {
      if (String(input) === base && init?.method === 'POST' && ++started > 1) {
        return new Response(JSON.stringify(session()), { status: 200 });
      }
      return stubbed?.(input, init) as Promise<Response>;
    });
    await waitFor(async () => expect(await slip()).toHaveProperty('disabled', false));
    await userEvent.type(await slip(), 'Open on Monday?{Enter}');
    expect(await screen.findByText(t.key.title)).toBeTruthy();
    await userEvent.type(await screen.findByLabelText(en.prooflab.keys.key), 'sk-test-123456');
    await userEvent.click(screen.getByRole('button', { name: en.prooflab.keys.save }));
    expect(await screen.findByText('Closed.')).toBeTruthy();
    expect(posts(calls, '/ask')).toEqual([{ text: 'Open on Monday?' }]);
  });

  it('teaches a note to everyone who got it wrong', async () => {
    const { calls } = show(session({ turns: [one] }), {
      [`POST ${base}/teach`]: {
        status: 200,
        body: session({
          notes: ['Closed on Mondays'],
          turns: [
            {
              ...one,
              answers: [
                [said('Yes!', { wrong: true }), said('Sorry, closed.')],
                [said('We are.', { wrong: true }), said('No.')],
                [said('Closed.')],
              ],
            },
          ],
        }),
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: t.whose(t.wrong, 'Pip') }));
    expect(screen.getByText(t.why('Pip'))).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: t.reasons.fact }));
    await userEvent.type(screen.getByLabelText(t.noteField), 'Closed on Mondays');
    await userEvent.click(screen.getByRole('button', { name: 'Juno' }));
    await userEvent.click(screen.getByRole('button', { name: t.pin }));
    expect(await screen.findByText('Sorry, closed.')).toBeTruthy();
    expect(posts(calls, '/teach')).toEqual([{ turn: 0, seats: [0, 1], note: 'Closed on Mondays' }]);
    expect(
      within(screen.getByRole('list', { name: t.wall })).getByText('Closed on Mondays'),
    ).toBeTruthy();
    // Trying again is not called right: only the person can say that.
    expect(screen.getAllByText(t.nth(2))).toHaveLength(2);
  });

  it('lets a missing answer be asked for again, in plain words', async () => {
    const failed = said('', { status: 'failed', output: null, problem: 'auth' });
    const { calls } = show(
      session({ turns: [{ ...one, answers: [[failed], [said('Hi')], [said('Hi')]] }] }),
      { [`POST ${base}/retry`]: { status: 200, body: session({ turns: [one] }) } },
    );
    expect(await screen.findByText(t.failed.auth ?? '')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: t.whose(t.retry, 'Pip') }));
    expect(await screen.findByText('Yes!')).toBeTruthy();
    expect(posts(calls, '/retry')).toEqual([{ turn: 0, seat: 0 }]);
  });

  it('keeps the question and offers more room when the limit would be passed', async () => {
    const { calls } = show(session({ turns: [one] }), {
      [`POST ${base}/ask`]: refused(409, 'over_limit', 'Nothing was sent.'),
      [`POST ${base}/limit`]: {
        status: 200,
        body: session({ turns: [one], limitUsd: '2.000000000' }),
      },
    });
    await screen.findByText('Yes!');
    await userEvent.type(await slip(), 'More?{Enter}');
    expect(await screen.findByText('Nothing was sent.')).toBeTruthy();
    expect(await slip()).toHaveProperty('value', 'More?');
    await userEvent.click(screen.getByRole('button', { name: t.allow('USD 1.00') }));
    await waitFor(() => expect(posts(calls, '/limit')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('Nothing was sent.')).toBeNull());
  });

  it('shows replies as plain text, never as markup', async () => {
    show(
      session({
        turns: [{ ...one, answers: [[said('<img src=x> <b>hi</b>')], [said('a')], [said('b')]] }],
      }),
    );
    expect(await screen.findByText('<img src=x> <b>hi</b>')).toBeTruthy();
  });

  it('reveals who was who, and hires with the notes saved first', async () => {
    const finished = session({ status: 'finished', turns: [one, one], reveal });
    const { calls, onDetails } = show(session({ turns: [one, one] }), {
      [`POST ${base}/finish`]: { status: 200, body: finished },
      [`POST ${base}/keep`]: {
        status: 200,
        body: { ...finished, reveal: { ...reveal, kept: true } },
      },
      [`PUT /api/v1/projects/${PROJECT}/prooflab/choice`]: refused(409, 'quota_reached'),
    });
    expect(screen.queryByText('Model A')).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: t.finish }));
    expect(await screen.findByRole('heading', { name: t.reveal.gets('Pip') })).toBeTruthy();
    expect(screen.getByText('Model C')).toBeTruthy();
    await userEvent.click(await screen.findByRole('button', { name: t.reveal.hire('Pip') }));
    expect(
      await screen.findByText(en.prooflab.runs.use.errors.quota_reached ?? 'missing'),
    ).toBeTruthy();
    const order = calls.map((c) => c.path.split('/').at(-1));
    expect(order.indexOf('keep')).toBeLessThan(order.lastIndexOf('choice'));
    await userEvent.click(screen.getByRole('button', { name: t.reveal.details }));
    expect(onDetails).toHaveBeenCalled();
  });

  it('asks once before throwing a round away', async () => {
    const { calls } = show(session({ turns: [one] }), {
      [`POST ${base}`]: { status: 200, body: session() },
    });
    await userEvent.click(await screen.findByRole('button', { name: t.restart }));
    expect(posts(calls, '')).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: t.restartSure }));
    expect(await screen.findByRole('heading', { name: t.title })).toBeTruthy();
    expect(posts(calls, '')).toEqual([{ prefer: [], restart: true }]);
  });
});

describe('what the reveal says', () => {
  it('ranks prices by measured cost, and never calls a silent one cheap', () => {
    expect(priceRank(reveal)).toEqual(['cheapest', 'middle', 'priciest']);
    const [a, b] = reveal.seats;
    if (!a || !b) throw new Error('seats');
    const silent = seat('Silent', 0, 0, '0.000000000');
    expect(priceRank({ ...reveal, seats: [a, silent, b] })).toEqual(['cheapest', null, 'priciest']);
  });

  it('says what the round showed, and how little that proves', () => {
    expect(lessonOf(reveal)).toBe(`${t.reveal.cheapestTaught} ${t.reveal.direction(2)}`);
    expect(lessonOf({ ...reveal, winner: 1 })).toContain(t.reveal.middle);
    expect(lessonOf({ ...reveal, winner: null })).toBe(t.reveal.nobodyWhy);
  });
});
