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

  it('planning mode still keeps the description for later', async () => {
    render(
      <ViewerContext.Provider value={signedIn}>
        <Composer />
      </ViewerContext.Provider>,
    );
    await userEvent.type(screen.getByRole('textbox'), 'A booking app{Enter}');
    expect(goTo).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(en.welcome.pendingSaved.plan);
  });

  it('signed out, chat mode explains instead of opening chat', async () => {
    render(<Composer />);
    await userEvent.click(screen.getByRole('radio', { name: en.welcome.modes.chat }));
    await userEvent.type(screen.getByRole('textbox'), 'Hello{Enter}');
    expect(goTo).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(en.welcome.pending.chat);
  });
});
