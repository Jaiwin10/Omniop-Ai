import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { Explorer } from './explorer';

const t = en.models;
const model = (key: string, name: string, price: string) => ({
  providerId: 'google',
  providerName: 'Google',
  modelKey: key,
  displayName: name,
  fields: {
    input_price: {
      value: price,
      status: 'agreed',
      stale: false,
      sources: [
        {
          sourceId: 'models-dev',
          value: price,
          firstSeenAt: '2026-12-01T00:00:00.000Z',
          lastConfirmedAt: '2026-12-02T00:00:00.000Z',
        },
      ],
    },
  },
});

let requests: string[] = [];
function serve(body: unknown) {
  requests = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      requests.push(String(input));
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
}
const list = (models: unknown[], hidden: unknown[] = []) => ({
  models,
  total: models.length,
  hidden,
});
const lastQuery = () => new URL(`http://x${requests.at(-1) ?? ''}`).searchParams;

beforeEach(() => window.history.replaceState(null, '', '/models'));
afterEach(() => vi.unstubAllGlobals());

describe('Explorer', () => {
  it('loads with the filters in the URL and says what a numeric filter hid', async () => {
    window.history.replaceState(null, '', '/models?maxInputPrice=1');
    serve(list([model('gemini-a', 'Gemini A', '0.3')], [{ field: 'input_price', count: 505 }]));
    render(<Explorer />);
    expect(await screen.findByRole('link', { name: 'Gemini A' })).toHaveAttribute(
      'href',
      '/models/google/gemini-a',
    );
    expect(lastQuery().get('maxInputPrice')).toBe('1');
    expect(screen.getByText(t.hiddenNote(505, t.fields.input_price ?? ''))).toBeInTheDocument();
  });

  it('can hide free listings and says how many it hid', async () => {
    serve(list([model('gemini-a', 'Gemini A', '0.3')]));
    render(<Explorer />);
    await screen.findByRole('link', { name: 'Gemini A' });
    expect(lastQuery().get('excludeFree')).toBeNull();
    serve({ ...list([model('gemini-a', 'Gemini A', '0.3')]), freeHidden: 12 });
    await userEvent.click(screen.getByRole('checkbox', { name: t.filters.excludeFree }));
    await vi.waitFor(() => expect(lastQuery().get('excludeFree')).toBe('true'));
    expect(await screen.findByText(t.freeHiddenNote(12))).toBeInTheDocument();
  });

  it('starts with the newest models from their makers', async () => {
    serve(list([model('gemini-a', 'Gemini A', '0.3')]));
    render(<Explorer />);
    await screen.findByRole('link', { name: 'Gemini A' });
    expect(Object.fromEntries(lastQuery())).toMatchObject({
      directOnly: 'true',
      sort: 'release_date',
      dir: 'desc',
    });
  });

  it('never opens empty: without known makers the first view shows every seller', async () => {
    serve(list([]));
    render(<Explorer />);
    await vi.waitFor(() => expect(requests).toHaveLength(2));
    expect(lastQuery().get('directOnly')).toBeNull();
    expect(lastQuery().get('sort')).toBe('release_date');
  });

  it('offers resellers when a search finds nothing from the makers', async () => {
    window.history.replaceState(null, '', '/models?directOnly=true&q=llama');
    serve(list([]));
    render(<Explorer />);
    await userEvent.click(await screen.findByRole('button', { name: t.includeResellers }));
    await vi.waitFor(() => expect(lastQuery().get('directOnly')).toBeNull());
    expect(lastQuery().get('q')).toBe('llama');
  });

  it('gives each row its sources and the date they were confirmed', async () => {
    serve(list([model('gemini-a', 'Gemini A', '0.3')]));
    render(<Explorer />);
    expect(await screen.findByText(t.rowSources('models.dev', '2 Dec 2026'))).toBeInTheDocument();
  });

  it('a changed filter updates the URL and the results', async () => {
    serve(list([model('gemini-a', 'Gemini A', '0.3')]));
    render(<Explorer />);
    await screen.findByRole('link', { name: 'Gemini A' });
    await userEvent.selectOptions(screen.getByLabelText(t.filters.sort), 'input_price');
    await vi.waitFor(() => expect(lastQuery().get('sort')).toBe('input_price'));
    expect(new URLSearchParams(window.location.search).get('sort')).toBe('input_price');
  });

  it('offers to clear filters when nothing matches', async () => {
    window.history.replaceState(null, '', '/models?q=zzz');
    serve(list([]));
    render(<Explorer />);
    await userEvent.click(await screen.findByRole('button', { name: t.clearFilters }));
    await vi.waitFor(() => expect(window.location.search).toBe(''));
  });

  it('compares up to four models', async () => {
    serve(list(['a', 'b', 'c', 'd', 'e'].map((k) => model(`m-${k}`, `Model ${k}`, '1'))));
    render(<Explorer />);
    await screen.findByRole('link', { name: 'Model a' });
    for (const k of ['a', 'b', 'c', 'd']) {
      await userEvent.click(
        screen.getAllByRole('checkbox', { name: t.compareModel(`Model ${k}`) })[0] as HTMLElement,
      );
    }
    const link = screen.getByRole('link', { name: t.compareCount(4) });
    expect(link.getAttribute('href')).toBe(
      '/models/compare?m=google%2Fm-a&m=google%2Fm-b&m=google%2Fm-c&m=google%2Fm-d',
    );
    await userEvent.click(
      screen.getAllByRole('checkbox', { name: t.compareModel('Model e') })[0] as HTMLElement,
    );
    expect(screen.getByRole('status')).toHaveTextContent(t.compareLimit);
    expect(
      screen.getAllByRole('checkbox', { name: t.compareModel('Model e') })[0],
    ).not.toBeChecked();
  });
});
