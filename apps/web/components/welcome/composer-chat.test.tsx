import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { PENDING_CHAT_KEY } from '../chat/chat-view';
import { ViewerContext } from '../viewer-provider';
import { Composer } from './composer';

vi.mock('../../lib/navigate', () => ({ goTo: vi.fn() }));
const { goTo } = await import('../../lib/navigate');

const signedIn = {
  status: 'ready',
  viewer: { user: { id: 'u', email: 'ana@example.test' } },
} as never;

afterEach(() => {
  vi.mocked(goTo).mockClear();
  window.sessionStorage.clear();
});

describe('Composer in chat mode', () => {
  it('opens a conversation with the question when signed in', async () => {
    render(
      <ViewerContext.Provider value={signedIn}>
        <Composer />
      </ViewerContext.Provider>,
    );
    await userEvent.click(screen.getByRole('radio', { name: en.welcome.modes.chat }));
    await userEvent.type(screen.getByRole('textbox'), 'Which model for support emails?{Enter}');
    expect(window.sessionStorage.getItem(PENDING_CHAT_KEY)).toBe('Which model for support emails?');
    expect(goTo).toHaveBeenCalledWith('/chat');
  });

  it('planning mode opens a new project when signed in', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            project: {
              id: '6f1c2d1e-0000-4000-8000-0000000000aa',
              conversationId: '6f1c2d1e-0000-4000-8000-0000000000bb',
            },
          }),
          { status: 201 },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <ViewerContext.Provider value={signedIn}>
        <Composer />
      </ViewerContext.Provider>,
    );
    await userEvent.type(screen.getByRole('textbox'), 'A booking app{Enter}');
    await vi.waitFor(() =>
      // Planning carries on in the project's conversation.
      expect(goTo).toHaveBeenCalledWith('/chat/6f1c2d1e-0000-4000-8000-0000000000bb'),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/projects',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ description: 'A booking app' }),
      }),
    );
    vi.unstubAllGlobals();
  });

  it('a second press while the first is working does not save the idea twice', async () => {
    const answers: ((response: Response) => void)[] = [];
    // The draft saves itself too; only the calls that make a project are counted.
    vi.stubGlobal('fetch', (url: string) =>
      url === '/api/v1/projects'
        ? new Promise<Response>((resolve) => answers.push(resolve))
        : Promise.resolve(new Response('{}')),
    );
    render(
      <ViewerContext.Provider value={signedIn}>
        <Composer />
      </ViewerContext.Provider>,
    );
    await userEvent.type(screen.getByRole('textbox'), 'A booking app{Enter}{Enter}');
    await userEvent.click(screen.getByRole('button', { name: en.welcome.submit.plan }));
    expect(answers).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent(en.projects.analysing);

    // After a failure the person can try again.
    answers[0]?.(
      new Response(JSON.stringify({ error: { code: 'provider_busy' } }), { status: 503 }),
    );
    await vi.waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(en.projects.errors.provider_busy ?? ''),
    );
    await userEvent.type(screen.getByRole('textbox'), '{Enter}');
    expect(answers).toHaveLength(2);
    vi.unstubAllGlobals();
  });

  it('planning mode explains a refusal in plain words', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: { code: 'not_understood', message: 'x', requestId: 'r' } }),
            {
              status: 422,
            },
          ),
      ),
    );
    render(
      <ViewerContext.Provider value={signedIn}>
        <Composer />
      </ViewerContext.Provider>,
    );
    await userEvent.type(screen.getByRole('textbox'), 'hmm{Enter}');
    expect(await screen.findByRole('status')).toHaveTextContent(
      en.projects.errors.not_understood ?? '',
    );
    expect(goTo).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('planning mode sends a greeting to a normal chat instead of a project', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: { code: 'not_a_project', message: 'x', requestId: 'r' } }),
            { status: 422 },
          ),
      ),
    );
    render(
      <ViewerContext.Provider value={signedIn}>
        <Composer />
      </ViewerContext.Provider>,
    );
    await userEvent.type(screen.getByRole('textbox'), 'hello{Enter}');
    await vi.waitFor(() => expect(goTo).toHaveBeenCalledWith('/chat'));
    expect(window.sessionStorage.getItem(PENDING_CHAT_KEY)).toBe('hello');
    vi.unstubAllGlobals();
  });

  it('signed out, chat mode explains instead of opening chat', async () => {
    render(<Composer />);
    await userEvent.click(screen.getByRole('radio', { name: en.welcome.modes.chat }));
    await userEvent.type(screen.getByRole('textbox'), 'Hello{Enter}');
    expect(goTo).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(en.welcome.pending.chat);
  });
});
