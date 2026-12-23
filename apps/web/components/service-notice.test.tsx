import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubFetch } from '../test/fetch-stub';
import { ServiceNotice } from './service-notice';
import { useViewer, ViewerProvider } from './viewer-provider';

const VIEWER = 'GET /api/v1/viewer';

function Who() {
  const viewer = useViewer();
  return <p>{viewer.status === 'loading' ? 'loading' : viewer.viewer ? 'in' : 'out'}</p>;
}
const notice = () => document.querySelector('[data-service-notice]');
const show = () =>
  render(
    <ViewerProvider>
      <ServiceNotice />
      <Who />
    </ViewerProvider>,
  );

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('ServiceNotice', () => {
  it('stays quiet when the service answers, signed in or not', async () => {
    stubFetch({ [VIEWER]: { status: 200, body: { viewer: null } } });
    show();
    expect(await screen.findByText('out')).toBeInTheDocument();
    expect(notice()).toBeEmptyDOMElement();
  });

  it('says what is paused, and clears once a check gets an answer', async () => {
    const routes = { [VIEWER]: { status: 500, body: {} as unknown } };
    stubFetch(routes);
    show();
    expect(await screen.findByText(/can't reach its data right now/)).toBeInTheDocument();
    routes[VIEWER] = { status: 200, body: { viewer: null } };
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(notice()).toBeEmptyDOMElement();
  });

  it('asks again by itself', async () => {
    vi.useFakeTimers();
    const routes = { [VIEWER]: { status: 502, body: {} as unknown } };
    const { calls } = stubFetch(routes);
    show();
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(calls).toHaveLength(1);
    routes[VIEWER] = { status: 200, body: { viewer: null } };
    await act(async () => vi.advanceTimersByTimeAsync(15_000));
    expect(calls).toHaveLength(2);
    expect(notice()).toBeEmptyDOMElement();
    // Back to normal: no more asking.
    await act(async () => vi.advanceTimersByTimeAsync(60_000));
    expect(calls).toHaveLength(2);
  });
});
