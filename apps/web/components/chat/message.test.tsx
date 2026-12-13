import type { ChatMessage } from '@omniop/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { MessageView } from './message';

const t = en.chat;
const reply = (overrides: Partial<ChatMessage> = {}): ChatMessage => ({
  id: '6f1c2d1e-0000-4000-8000-0000000000a1',
  conversationId: '6f1c2d1e-0000-4000-8000-0000000000a0',
  role: 'assistant',
  content: 'A **plain** answer.',
  status: 'complete',
  errorCode: null,
  model: 'google/gemini-3.5-flash-lite',
  createdAt: '2026-12-02T12:00:00.000Z',
  feedback: null,
  ...overrides,
});
const actions = () => ({
  onCopy: vi.fn(async () => undefined),
  onRegenerate: vi.fn(),
  onFeedback: vi.fn(),
  onEdit: vi.fn(),
});

describe('MessageView', () => {
  it('renders the reply as Markdown with copy, regenerate and feedback', async () => {
    const a = actions();
    render(<MessageView message={reply()} isLast streaming={false} {...a} />);
    expect(screen.getByText('plain').tagName).toBe('STRONG');
    await userEvent.click(screen.getByRole('button', { name: t.copy }));
    expect(a.onCopy).toHaveBeenCalledWith('A **plain** answer.');
    expect(await screen.findByRole('button', { name: t.copied })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.regenerate }));
    expect(a.onRegenerate).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: t.helpful }));
    expect(a.onFeedback).toHaveBeenCalledWith('up');
  });

  it('shows feedback already given as pressed', () => {
    render(
      <MessageView
        message={reply({ feedback: { rating: 'down', comment: null } })}
        isLast
        streaming={false}
        {...actions()}
      />,
    );
    expect(screen.getByRole('button', { name: t.notHelpful })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('explains a reply that did not finish and offers to try again', async () => {
    const a = actions();
    render(
      <MessageView
        message={reply({ status: 'failed', errorCode: 'provider_busy', content: 'Half' })}
        isLast
        streaming={false}
        {...a}
      />,
    );
    expect(screen.getByText(t.endings.provider_busy)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.retry }));
    expect(a.onRegenerate).toHaveBeenCalled();
  });

  it('lets a person edit their last message', async () => {
    const a = actions();
    render(
      <MessageView
        message={reply({ role: 'user', content: 'Old question', model: null })}
        isLast
        streaming={false}
        {...a}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: t.edit }));
    const box = screen.getByLabelText(t.editLabel);
    await userEvent.clear(box);
    await userEvent.type(box, 'New question');
    await userEvent.click(screen.getByRole('button', { name: t.saveEdit }));
    expect(a.onEdit).toHaveBeenCalledWith('New question');
  });

  it('hides actions while a reply streams', () => {
    render(
      <MessageView message={reply({ status: 'streaming' })} isLast streaming {...actions()} />,
    );
    expect(screen.queryByRole('button', { name: t.regenerate })).toBeNull();
  });

  it('says when a streaming reply is checking the model catalogue', () => {
    const live = reply({ status: 'streaming', content: 'Let me check.' });
    const { rerender } = render(
      <MessageView message={live} isLast streaming lookingUp {...actions()} />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(t.lookingUp);
    rerender(<MessageView message={live} isLast streaming {...actions()} />);
    expect(screen.queryByText(t.lookingUp)).toBeNull();
  });

  it('says when a streaming reply is saving answers to the project being planned', () => {
    const live = reply({ status: 'streaming', content: 'Noted.' });
    render(<MessageView message={live} isLast streaming lookingUp="project" {...actions()} />);
    expect(screen.getByRole('status')).toHaveTextContent(t.updatingProject);
  });

  it('keeps the answering model private, and says plainly when a test stand-in answered', () => {
    const { rerender } = render(
      <MessageView message={reply()} isLast streaming={false} {...actions()} />,
    );
    expect(screen.queryByText('google/gemini-3.5-flash-lite')).toBeNull();
    rerender(
      <MessageView
        message={reply({ model: 'fake/stand-in' })}
        isLast
        streaming={false}
        {...actions()}
      />,
    );
    expect(screen.getByText(t.standIn)).toBeInTheDocument();
    expect(screen.queryByText('fake/stand-in')).toBeNull();
  });
});
