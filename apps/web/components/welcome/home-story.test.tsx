import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { en } from '../../lib/i18n/en';
import { HomeFacts, HomeStory, StartButton } from './home-story';

describe('HomeStory', () => {
  it('tells what Omniop does in five honest steps', () => {
    render(<HomeStory />);
    expect(
      screen.getByRole('heading', { level: 2, name: en.welcome.story.stepsTitle }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(en.welcome.story.steps.length);
  });

  it('Start planning takes you to the prompt', async () => {
    render(
      <>
        <StartButton />
        <textarea aria-label="prompt" data-welcome-prompt />
      </>,
    );
    await userEvent.click(screen.getByRole('button', { name: en.welcome.start }));
    expect(screen.getByLabelText('prompt')).toHaveFocus();
  });

  it('marks the key words of the statement', () => {
    const { container } = render(<HomeStory />);
    const keys = [...container.querySelectorAll('.story-words .k')].map((el) =>
      el.textContent?.trim(),
    );
    expect(keys).toEqual(['build', 'cost,', 'works,']);
  });
});

describe('HomeFacts', () => {
  it('never promises "never used for training" on the free AI plan', () => {
    const { rerender } = render(<HomeFacts tier="free" />);
    expect(screen.queryByText(/never used for training/i)).toBeNull();
    expect(screen.getByText(en.welcome.factsFree[2] as string)).toBeInTheDocument();
    rerender(<HomeFacts tier="paid" />);
    expect(screen.getByText('Your data is never used for training')).toBeInTheDocument();
  });
});
