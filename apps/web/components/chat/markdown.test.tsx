import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Markdown } from './markdown';

describe('Markdown', () => {
  it('renders GitHub-style tables and code', () => {
    render(
      <Markdown
        text={'| Model | Price |\n| --- | --- |\n| A | 1 |\n\n`code` and\n\n```\nblock\n```'}
      />,
    );
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'A' })).toBeInTheDocument();
    expect(screen.getByText('block')).toBeInTheDocument();
  });

  it('never renders raw HTML', () => {
    const { container } = render(
      <Markdown text={'Hi <script>alert(1)</script><img src=x onerror=alert(1)>'} />,
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
  });

  it('keeps web and email links, drops script links', () => {
    render(
      <Markdown
        text={'[safe](https://ai.google.dev) [mail](mailto:a@b.test) [bad](javascript:alert(1))'}
      />,
    );
    expect(screen.getByRole('link', { name: 'safe' })).toHaveAttribute(
      'href',
      'https://ai.google.dev',
    );
    expect(screen.getByRole('link', { name: 'safe' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    expect(screen.getByRole('link', { name: 'mail' })).toHaveAttribute('href', 'mailto:a@b.test');
    expect(screen.queryByRole('link', { name: 'bad' })).toBeNull();
  });
});
