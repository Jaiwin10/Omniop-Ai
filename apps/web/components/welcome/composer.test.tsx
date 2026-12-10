import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { en } from '../../lib/i18n/en';
import { Composer } from './composer';

const prompt = () => screen.getByRole('textbox');

describe('Composer', () => {
  it('starts in planning mode and switches to chat with its own placeholder and examples', async () => {
    render(<Composer />);
    expect(prompt()).toHaveAttribute('placeholder', en.welcome.placeholder.plan);
    expect(
      screen.getByRole('button', { name: en.welcome.suggestions.plan[0] }),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: en.welcome.modes.chat }));
    expect(screen.getByRole('radio', { name: en.welcome.modes.chat })).toBeChecked();
    expect(prompt()).toHaveAttribute('placeholder', en.welcome.placeholder.chat);
    expect(
      screen.getByRole('button', { name: en.welcome.suggestions.chat[0] }),
    ).toBeInTheDocument();
  });

  it('fills the prompt from an example and focuses it', async () => {
    render(<Composer />);
    await userEvent.click(screen.getByRole('button', { name: en.welcome.suggestions.plan[1] }));
    expect(prompt()).toHaveValue(en.welcome.suggestions.plan[1]);
    expect(prompt()).toHaveFocus();
  });

  it('submits with Enter, gives an honest status and keeps the text', async () => {
    render(<Composer />);
    await userEvent.type(prompt(), 'A booking app for yoga studios{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent(en.welcome.pending.plan);
    expect(screen.getByRole('link', { name: en.welcome.signInToContinue })).toHaveAttribute(
      'href',
      '/sign-in',
    );
    expect(prompt()).toHaveValue('A booking app for yoga studios');
    expect(window.localStorage.getItem('omniop-draft')).toBe('A booking app for yoga studios');
  });

  it('adds a new line with Shift+Enter instead of submitting', async () => {
    render(<Composer />);
    await userEvent.type(prompt(), 'Line one{Shift>}{Enter}{/Shift}Line two');
    expect(prompt()).toHaveValue('Line one\nLine two');
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('asks for a description when the prompt is empty', async () => {
    render(<Composer />);
    await userEvent.click(screen.getByRole('button', { name: en.welcome.submit.plan }));
    expect(screen.getByRole('status')).toHaveTextContent(en.welcome.emptyPrompt);
    expect(prompt()).toHaveFocus();
  });

  it('caps the prompt height so long text scrolls inside it', () => {
    render(<Composer />);
    expect(prompt().className).toMatch(/max-h-/);
  });
});
