import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { ChatComposer } from './composer';

const t = en.chat;

const pointer = (coarse: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: coarse && query === '(pointer: coarse)',
  }));

afterEach(() => vi.unstubAllGlobals());

describe('ChatComposer', () => {
  it('sends with Enter and adds a line with Shift+Enter', async () => {
    const onSend = vi.fn();
    render(<ChatComposer streaming={false} onSend={onSend} onStop={vi.fn()} />);
    const box = screen.getByLabelText(t.promptLabel);
    await userEvent.type(box, 'Line one{Shift>}{Enter}{/Shift}Line two');
    expect(onSend).not.toHaveBeenCalled();
    await userEvent.type(box, '{Enter}');
    expect(onSend).toHaveBeenCalledWith('Line one\nLine two');
    expect(box).toHaveValue('');
  });

  it('does not send an empty message', async () => {
    const onSend = vi.fn();
    render(<ChatComposer streaming={false} onSend={onSend} onStop={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(t.promptLabel), '   {Enter}');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('while a reply streams, Send becomes Stop', async () => {
    const onStop = vi.fn();
    render(<ChatComposer streaming onSend={vi.fn()} onStop={onStop} />);
    expect(screen.queryByRole('button', { name: t.send })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: t.stop }));
    expect(onStop).toHaveBeenCalledOnce();
  });

  it('is ready to type in with a mouse or trackpad', () => {
    pointer(false);
    render(<ChatComposer streaming={false} autoFocus onSend={vi.fn()} onStop={vi.fn()} />);
    expect(screen.getByLabelText(t.promptLabel)).toHaveFocus();
  });

  it('leaves the keyboard closed on touch screens until someone taps', () => {
    pointer(true);
    render(<ChatComposer streaming={false} autoFocus onSend={vi.fn()} onStop={vi.fn()} />);
    expect(screen.getByLabelText(t.promptLabel)).not.toHaveFocus();
  });
});
