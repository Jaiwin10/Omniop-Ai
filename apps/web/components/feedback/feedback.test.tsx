import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { FeedbackInbox } from '../admin/feedback-inbox';
import { FeedbackForm } from './feedback';
import { GettingStarted } from './getting-started';

const t = en.feedback;
afterEach(() => vi.unstubAllGlobals());

describe('FeedbackForm', () => {
  it('sends the message with the page it came from, and thanks the person', async () => {
    const api = stubFetch({ 'POST /api/v1/feedback': { status: 201, body: { received: true } } });
    render(<FeedbackForm page="/projects/abc" onDone={() => undefined} />);
    await userEvent.type(screen.getByLabelText(t.label), 'The cost table confused me.');
    await userEvent.click(screen.getByRole('button', { name: t.send }));
    expect(api.calls[0]?.body).toEqual({
      message: 'The cost table confused me.',
      page: '/projects/abc',
    });
    expect(await screen.findByText(t.thanks)).toBeTruthy();
  });
});

describe('FeedbackInbox', () => {
  it('lists feedback and marks it handled', async () => {
    const ID = '6f1c2d1e-0000-4000-8000-0000000000e1';
    const api = stubFetch({
      'GET /api/v1/admin/feedback': {
        status: 200,
        body: {
          feedback: [
            {
              id: ID,
              email: 'ana@example.test',
              message: '<b>Hi</b>',
              page: '/projects',
              createdAt: '2026-12-10T10:00:00.000Z',
              handledAt: null,
            },
          ],
        },
      },
      [`POST /api/v1/admin/feedback/${ID}/handled`]: { status: 200, body: { handled: true } },
    });
    render(<FeedbackInbox />);
    expect(await screen.findByText('<b>Hi</b>')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: en.admin.feedback.markHandled }));
    expect(api.calls.some((c) => c.path.endsWith('/handled'))).toBe(true);
    expect(await screen.findByText(en.admin.feedback.handled)).toBeTruthy();
  });
});

describe('GettingStarted', () => {
  it('explains the steps in order', () => {
    render(<GettingStarted />);
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toHaveLength(en.onboarding.steps.length);
    expect(items[0]).toContain(en.onboarding.steps[0]?.title ?? '');
  });
});
