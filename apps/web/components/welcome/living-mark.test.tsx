import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { LivingMark } from './living-mark';

function mockReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: reduce && query.includes('reduce'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

describe('LivingMark', () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is a button that takes you to the prompt', async () => {
    mockReducedMotion(true);
    render(
      <>
        <LivingMark />
        <textarea aria-label="prompt" data-welcome-prompt />
      </>,
    );
    await userEvent.click(screen.getByRole('button', { name: en.welcome.markLabel }));
    expect(screen.getByLabelText('prompt')).toHaveFocus();
  });

  it('jumps to the prompt without animating when motion is reduced', async () => {
    mockReducedMotion(true);
    const scrollIntoView = vi.fn();
    render(
      <>
        <LivingMark />
        <textarea aria-label="prompt" data-welcome-prompt />
      </>,
    );
    (screen.getByLabelText('prompt') as HTMLElement).scrollIntoView = scrollIntoView;
    await userEvent.click(screen.getByRole('button', { name: en.welcome.markLabel }));
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' });
  });

  it('keeps the mint lens still and says hello at once with reduced motion', () => {
    mockReducedMotion(true);
    const { container } = render(<LivingMark />);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(container.querySelector('.focus-dot')?.getAttribute('transform')).toBe(
      'translate(37 27)',
    );
    expect(container.querySelector('.lens-say')).toHaveTextContent(en.welcome.greeting);
  });

  it('types its greeting after the entrance when motion is allowed', () => {
    mockReducedMotion(false);
    const { container } = render(<LivingMark />);
    expect(container.querySelector('.lens-say')?.textContent).toBe('');
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(container.querySelector('.lens-say')).toHaveTextContent(en.welcome.greeting);
  });
});
