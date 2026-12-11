import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { en } from '../lib/i18n/en';
import { AiDataNoticeView } from './ai-data-notice';

describe('AiDataNoticeView', () => {
  it('warns about sensitive information on the free AI plan, with a link to the policy', () => {
    render(<AiDataNoticeView tier="free" />);
    expect(screen.getByRole('note')).toHaveTextContent(en.aiNotice.free);
    expect(screen.getByRole('link', { name: en.aiNotice.more })).toHaveAttribute(
      'href',
      '/privacy',
    );
  });

  it('shows nothing on the paid plan', () => {
    const { container } = render(<AiDataNoticeView tier="paid" />);
    expect(container).toBeEmptyDOMElement();
  });
});
